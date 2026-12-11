package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"
)

//go:embed schema.sql ui_dist/*
var assets embed.FS
var db *sql.DB
var storage, secret string

type M = map[string]any
type handler func(http.ResponseWriter, *http.Request) error
type problem struct {
	status int
	msg    string
}

func (e problem) Error() string { return e.msg }
func bad(s string) error        { return problem{400, s} }
func denied() error             { return problem{403, "Bạn không có quyền thực hiện thao tác này."} }
func missing() error            { return problem{404, "Không tìm thấy dữ liệu."} }
func unauth() error             { return problem{401, "Phiên đăng nhập đã hết hiệu lực."} }
func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
func id() string {
	b := make([]byte, 16)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b)
}
func hash(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }
func jsonstr(v any) string {
	b, e := json.Marshal(v)
	if e != nil {
		panic(e)
	}
	return string(b)
}
func decode(r *http.Request, v any) error {
	d := json.NewDecoder(io.LimitReader(r.Body, 4<<20))
	if e := d.Decode(v); e != nil {
		return bad("Dữ liệu JSON không hợp lệ.")
	}
	return nil
}
func send(w http.ResponseWriter, v any) error {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	return json.NewEncoder(w).Encode(v)
}
func wrap(h handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if e := h(w, r); e != nil {
			p := problem{500, "Máy chủ chưa xử lý được yêu cầu."}
			if errors.Is(e, sql.ErrNoRows) {
				p = problem{404, "Không tìm thấy dữ liệu."}
			} else if !errors.As(e, &p) {
				log.Print(r.Method, " ", r.URL.Path, " ", e)
			}
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(p.status)
			_ = json.NewEncoder(w).Encode(M{"error": p.msg})
		}
	}
}
func rows(query string, args ...any) ([]M, error) {
	rs, e := db.Query("SELECT row_to_json(q) FROM ("+query+") q", args...)
	if e != nil {
		return nil, e
	}
	defer rs.Close()
	out := []M{}
	for rs.Next() {
		var b []byte
		if e = rs.Scan(&b); e != nil {
			return nil, e
		}
		var m M
		if e = json.Unmarshal(b, &m); e != nil {
			return nil, e
		}
		out = append(out, m)
	}
	return out, rs.Err()
}
func replyRows(w http.ResponseWriter, query string, args ...any) error {
	res, e := rows(query, args...)
	if e != nil {
		return e
	}
	return send(w, res)
}
func audit(actor, unit, action, object string) {
	_, e := db.Exec("INSERT INTO audit(actor,unit,action,object) VALUES($1,$2,$3,$4)", actor, unit, action, object)
	if e != nil {
		log.Print("audit ", e)
	}
}
func bearer(r *http.Request) string {
	return strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
}
func num(s string, d int) int {
	x, e := strconv.Atoi(s)
	if e != nil {
		return d
	}
	return x
}

type User struct {
	ID, Login, Role, Unit string
	Units, Boxes          []string
}

func has(l []string, s string) bool {
	for _, v := range l {
		if v == s {
			return true
		}
	}
	return false
}
func (u User) scope(unit string) bool {
	return u.Role == "super" || unit != "" && (u.Unit == unit || has(u.Units, unit))
}
func (u User) box(s string) bool             { return u.Role != "operator" || has(u.Boxes, s) }
func identity(r *http.Request) (User, error) { return tokenUser(bearer(r), "access") }

type adminHandler func(http.ResponseWriter, *http.Request, User, string) error

func admin(fn adminHandler) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		u, e := identity(r)
		if e != nil {
			return e
		}
		unit := r.URL.Query().Get("unit")
		if unit == "" {
			unit = u.Unit
		}
		if !u.scope(unit) {
			return denied()
		}
		return fn(w, r, u, unit)
	}
}
func lock(tx *sql.Tx, k string) error {
	_, e := tx.Exec("SELECT pg_advisory_xact_lock(hashtext($1))", k)
	return e
}
func validBox(box, unit string) bool {
	var b bool
	return db.QueryRow("SELECT EXISTS(SELECT 1 FROM devices WHERE id=$1 AND unit=$2 AND NOT revoked)", box, unit).Scan(&b) == nil && b
}
func statusOK(w http.ResponseWriter) error { return send(w, M{"ok": true}) }
func main() {
	var e error
	secret = os.Getenv("JWT_SECRET")
	if len(secret) < 32 {
		log.Fatal("JWT_SECRET requires 32 characters")
	}
	storage = env("MEDIA_DIR", "data")
	if e = os.MkdirAll(storage, 0700); e != nil {
		log.Fatal(e)
	}
	db, e = sql.Open("postgres", os.Getenv("DATABASE_URL"))
	if e != nil {
		log.Fatal(e)
	}
	db.SetMaxOpenConns(30)
	for i := 0; i < 30; i++ {
		e = db.Ping()
		if e == nil {
			break
		}
		time.Sleep(time.Second)
	}
	if e != nil {
		log.Fatal(e)
	}
	schema, _ := assets.ReadFile("schema.sql")
	if _, e = db.Exec(string(schema)); e != nil {
		log.Fatal(e)
	}
	_, e = db.Exec("INSERT INTO units(id,name) VALUES('main','Đơn vị chính') ON CONFLICT DO NOTHING")
	if e != nil {
		log.Fatal(e)
	}
	var exists bool
	if e = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users)").Scan(&exists); e != nil {
		log.Fatal(e)
	}
	if !exists {
		pw := os.Getenv("ADMIN_PASSWORD")
		if len(pw) < 12 {
			log.Fatal("Set ADMIN_PASSWORD (12+ characters)")
		}
		enc, e := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
		if e != nil {
			log.Fatal(e)
		}
		_, e = db.Exec("INSERT INTO users(id,login,password,role,unit) VALUES($1,$2,$3,'super','main') ON CONFLICT(login) DO NOTHING", id(), env("ADMIN_LOGIN", "admin"), string(enc))
		if e != nil {
			log.Fatal(e)
		}
	}
	mux := http.NewServeMux()
	registerAuth(mux)
	registerAdmin(mux)
	registerMedia(mux)
	registerPlans(mux)
	registerDevices(mux)
	registerOps(mux)
	mux.HandleFunc("GET /health", wrap(func(w http.ResponseWriter, r *http.Request) error {
		if e := db.PingContext(r.Context()); e != nil {
			return e
		}
		return statusOK(w)
	}))
	web, _ := fs.Sub(assets, "ui_dist")
	mux.Handle("GET /", http.FileServer(http.FS(web)))
	go mediaWorkers()
	go incidentsLoop()
	log.Print("LED Control ", env("LISTEN", ":8879"))
	srv := http.Server{Addr: env("LISTEN", ":8879"), Handler: mux, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
