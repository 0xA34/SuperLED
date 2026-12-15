package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"golang.org/x/crypto/bcrypt"
	"image"
	"image/color"
	"image/png"
	"math/big"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

type challenge struct {
	answer string
	until  time.Time
}
type window struct {
	start time.Time
	count int
}

var gateMu sync.Mutex
var challenges = map[string]challenge{}
var limits = map[string]window{}

func rate(k string, limit int, d time.Duration) bool {
	gateMu.Lock()
	defer gateMu.Unlock()
	now := time.Now()
	v := limits[k]
	if now.Sub(v.start) >= d {
		v = window{start: now}
	}
	v.count++
	limits[k] = v
	return v.count <= limit
}
func ip(r *http.Request) string { host, _, _ := net.SplitHostPort(r.RemoteAddr); return host }
func digit(n int) int {
	v, e := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if e != nil {
		panic(e)
	}
	return int(v.Int64())
}

var glyph = []string{"111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"}

func captcha(w http.ResponseWriter, r *http.Request) error {
	if !rate("pic"+ip(r), 30, time.Minute) {
		return problem{429, "Thử lại sau một phút."}
	}
	im := image.NewRGBA(image.Rect(0, 0, 144, 42))
	for y := 0; y < 42; y++ {
		for x := 0; x < 144; x++ {
			v := uint8(225 + digit(24))
			im.Set(x, y, color.RGBA{v, v, 250, 255})
		}
	}
	answer := ""
	for i := 0; i < 5; i++ {
		n := digit(10)
		answer += string(rune('0' + n))
		ox, oy := 7+i*27+digit(4), 6+digit(5)
		for j, c := range glyph[n] {
			if c == '1' {
				for y := 0; y < 5; y++ {
					for x := 0; x < 5; x++ {
						im.Set(ox+(j%3)*5+x, oy+j/3*5+y, color.RGBA{39, 56, 94, 255})
					}
				}
			}
		}
	}
	k := id()
	gateMu.Lock()
	challenges[k] = challenge{answer, time.Now().Add(3 * time.Minute)}
	gateMu.Unlock()
	var b bytes.Buffer
	_ = png.Encode(&b, im)
	return send(w, M{"id": k, "image": "data:image/png;base64," + base64.StdEncoding.EncodeToString(b.Bytes())})
}

type claims struct {
	Sub  string `json:"sub"`
	Sid  string `json:"sid"`
	Kind string `json:"kind"`
	Exp  int64  `json:"exp"`
}

func sign(c claims) string {
	p := "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." + base64.RawURLEncoding.EncodeToString([]byte(jsonstr(c)))
	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(p))
	return p + "." + base64.RawURLEncoding.EncodeToString(h.Sum(nil))
}
func parse(t, kind string) (claims, bool) {
	var c claims
	p := strings.Split(t, ".")
	if len(p) != 3 {
		return c, false
	}
	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(p[0] + "." + p[1]))
	sig, e := base64.RawURLEncoding.DecodeString(p[2])
	if e != nil || !hmac.Equal(h.Sum(nil), sig) {
		return c, false
	}
	b, e := base64.RawURLEncoding.DecodeString(p[1])
	if e != nil || json.Unmarshal(b, &c) != nil {
		return c, false
	}
	return c, c.Kind == kind && c.Exp > time.Now().Unix()
}
func tokenUser(t, kind string) (User, error) {
	u, _, err := authenticatedSession(t, kind)
	return u, err
}

func authenticatedSession(t, kind string) (User, claims, error) {
	c, ok := parse(t, kind)
	if !ok {
		return User{}, claims{}, unauth()
	}
	var u User
	var us, bs []byte
	var expires time.Time
	e := db.QueryRow(`SELECT u.id, u.login, u.role, u.unit, u.units, u.boxes, s.expires
		FROM users u JOIN sessions s ON s.owner_id = u.id
		WHERE s.id = $1 AND u.id = $2 AND NOT u.disabled AND s.expires > now()`,
		c.Sid, c.Sub).Scan(&u.ID, &u.Login, &u.Role, &u.Unit, &us, &bs, &expires)
	if e != nil {
		return User{}, claims{}, unauth()
	}
	c.Exp = min(c.Exp, expires.Unix())
	if c.Exp <= time.Now().Unix() {
		return User{}, claims{}, unauth()
	}
	json.Unmarshal(us, &u.Units)
	json.Unmarshal(bs, &u.Boxes)
	return u, c, nil
}
func issue(w http.ResponseWriter, uid, sid string, exp int64) error {
	accessExp := min(time.Now().Add(15*time.Minute).Unix(), exp)
	return send(w, M{"access": sign(claims{uid, sid, "access", accessExp}), "refresh": sign(claims{uid, sid, "refresh", exp})})
}
func login(w http.ResponseWriter, r *http.Request) error {
	var p struct{ Login, Password, ID, Answer string }
	if e := decode(r, &p); e != nil {
		return e
	}
	p.Login = strings.ToLower(strings.TrimSpace(p.Login))
	burst := max(1, num(env("LOGIN_MAX_PER_SECOND", "5"), 5))
	maxAttempts := max(1, num(env("LOGIN_MAX_ATTEMPTS", "20"), 20))
	window := time.Second * time.Duration(max(1, num(env("LOGIN_WINDOW_SECONDS", "60"), 60)))
	if !rate("ip"+ip(r), burst, time.Second) || !rate("login"+p.Login, burst, time.Second) || !rate("slow"+p.Login, maxAttempts, window) {
		return problem{429, "Quá nhiều yêu cầu. Hãy thử lại sau."}
	}
	gateMu.Lock()
	c, ok := challenges[p.ID]
	delete(challenges, p.ID)
	gateMu.Unlock()
	if !ok || time.Now().After(c.until) || c.answer != p.Answer {
		return bad("Mã xác nhận sai hoặc đã hết hạn.")
	}
	var uid, pw, unit string
	e := db.QueryRow("SELECT id,password,unit FROM users WHERE login=$1 AND NOT disabled", p.Login).Scan(&uid, &pw, &unit)
	if e != nil || bcrypt.CompareHashAndPassword([]byte(pw), []byte(p.Password)) != nil {
		audit(p.Login, "", "login_failed", "")
		return unauth()
	}
	sid := id()
	exp := time.Now().Add(3 * time.Hour)
	// Recheck the credential under a shared row lock. Concurrent account changes
	// either precede this insert or revoke the newly created session afterward.
	result, e := db.ExecContext(r.Context(), `INSERT INTO sessions (id, owner_id, expires)
		SELECT $1, id, $2 FROM users
		WHERE id = $3 AND password = $4 AND NOT disabled
		FOR SHARE
		ON CONFLICT (owner_id) DO UPDATE SET id = EXCLUDED.id, expires = EXCLUDED.expires`,
		sid, exp, uid, pw)
	if e != nil {
		return e
	}
	n, e := result.RowsAffected()
	if e != nil {
		return e
	}
	if n == 0 {
		return unauth()
	}
	audit(p.Login, unit, "login", "")
	return issue(w, uid, sid, exp.Unix())
}
func registerAuth(m *http.ServeMux) {
	m.HandleFunc("GET /api/captcha", wrap(captcha))
	m.HandleFunc("POST /api/login", wrap(login))
	m.HandleFunc("POST /api/refresh", wrap(func(w http.ResponseWriter, r *http.Request) error {
		u, c, e := authenticatedSession(bearer(r), "refresh")
		if e != nil {
			return e
		}
		return issue(w, u.ID, c.Sid, c.Exp)
	}))
	m.HandleFunc("POST /api/logout", wrap(func(w http.ResponseWriter, r *http.Request) error {
		c, ok := parse(bearer(r), "access")
		if !ok {
			return unauth()
		}
		_, e := db.Exec("DELETE FROM sessions WHERE id=$1", c.Sid)
		return e
	}))
	m.HandleFunc("GET /api/me", wrap(func(w http.ResponseWriter, r *http.Request) error {
		u, e := identity(r)
		if e != nil {
			return e
		}
		return send(w, u)
	}))
	go func() {
		for range time.Tick(time.Minute) {
			now := time.Now()
			gateMu.Lock()
			for k, v := range challenges {
				if now.After(v.until) {
					delete(challenges, k)
				}
			}
			for k, v := range limits {
				if now.Sub(v.start) > 10*time.Minute {
					delete(limits, k)
				}
			}
			gateMu.Unlock()
			_, _ = db.Exec("DELETE FROM sessions WHERE expires<now()")
			_, _ = db.Exec("DELETE FROM pairs WHERE expires<now()")
		}
	}()
}
