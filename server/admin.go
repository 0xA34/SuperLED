package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

type Config struct {
	Zone                                                              string
	Width, Height, X, Y, W, H, Bitrate, BoxKbps, SiteKbps, EmailDelay int
	Fit, From, To, Email                                              string
	Review                                                            bool
}

func defaults() Config {
	return Config{Zone: "Asia/Ho_Chi_Minh", Width: 1920, Height: 1080, W: 1920, H: 1080, Fit: "contain", Bitrate: 3500, EmailDelay: 300}
}
func cfg(unit string) (Config, error) {
	c := defaults()
	var b []byte
	e := db.QueryRow("SELECT config FROM units WHERE id=$1", unit).Scan(&b)
	if e == nil {
		e = json.Unmarshal(b, &c)
	}
	return c, e
}
func (c Config) valid() bool {
	_, e := time.LoadLocation(c.Zone)
	_, mailErr := mail.ParseAddress(c.Email)
	return e == nil && c.Width >= 16 && c.Height >= 16 && c.Width <= 4096 && c.Height <= 4096 && c.Width%2 == 0 && c.Height%2 == 0 && c.W >= 2 && c.H >= 2 && c.X >= 0 && c.Y >= 0 && c.X+c.W <= c.Width && c.Y+c.H <= c.Height && (c.Fit == "contain" || c.Fit == "cover" || c.Fit == "stretch") && c.Bitrate >= 128 && c.Bitrate <= 50000 && c.BoxKbps >= 0 && c.SiteKbps >= 0 && c.EmailDelay >= 0 && (c.Email == "" || mailErr == nil) && ((c.From == "" && c.To == "") || (minute(c.From) >= 0 && minute(c.To) >= 0 && c.From != c.To))
}

var errUnitNotFound = problem{http.StatusNotFound, "Không tìm thấy đơn vị."}

// Each statement targets a single unit by its primary key.
func requireUnit(result sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return errUnitNotFound
	}
	return nil
}

func registerAdmin(m *http.ServeMux) {
	m.HandleFunc("GET /api/units", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		return replyRows(w, "SELECT id,name,parent FROM units WHERE $1 OR id=ANY($2) ORDER BY name", u.Role == "super", pq.Array(append(u.Units, u.Unit)))
	})))
	m.HandleFunc("POST /api/units", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role != "super" {
			return denied()
		}
		var p struct{ ID, Name, Parent string }
		if e := decode(r, &p); e != nil {
			return e
		}
		if strings.TrimSpace(p.Name) == "" {
			return bad("Nhập tên đơn vị.")
		}
		if p.ID == "" {
			p.ID = id()
		}
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		if e = lock(tx, "tree"); e != nil {
			return e
		}
		var cycle bool
		e = tx.QueryRow("WITH RECURSIVE anc(id,parent) AS (SELECT id,parent FROM units WHERE id=$1 UNION ALL SELECT u.id,u.parent FROM units u JOIN anc a ON u.id=a.parent) SELECT EXISTS(SELECT 1 FROM anc WHERE id=$2)", p.Parent, p.ID).Scan(&cycle)
		if e != nil {
			return e
		}
		if cycle || p.Parent == p.ID {
			return bad("Đơn vị cha tạo vòng lặp.")
		}
		_, e = tx.Exec("INSERT INTO units(id,name,parent) VALUES($1,$2,NULLIF($3,'')) ON CONFLICT(id) DO UPDATE SET name=excluded.name,parent=excluded.parent", p.ID, p.Name, p.Parent)
		if e != nil {
			return bad("Đơn vị cha không tồn tại.")
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		audit(u.Login, p.ID, "save_unit", p.ID)
		return send(w, M{"id": p.ID})
	})))
	m.HandleFunc("DELETE /api/units/{id}", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role != "super" {
			return denied()
		}
		v := r.PathValue("id")
		if v == "main" {
			return bad("Đơn vị gốc đang được sử dụng.")
		}
		if e := requireUnit(db.Exec("DELETE FROM units WHERE id=$1", v)); e != nil {
			var pe *pq.Error
			if errors.As(e, &pe) && pe.Code == "23503" {
				return bad("Đơn vị còn tài khoản, dữ liệu hoặc thiết bị liên kết.")
			}
			return e
		}
		return statusOK(w)
	})))
	m.HandleFunc("GET /api/config", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		c, e := cfg(z)
		if e != nil {
			return e
		}
		if u.Role == "operator" {
			c.Email = ""
		}
		return send(w, c)
	})))
	m.HandleFunc("PUT /api/config", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		c := defaults()
		if e := decode(r, &c); e != nil {
			return e
		}
		if !c.valid() {
			return bad("Kiểm tra múi giờ, vùng ảnh, bitrate, email và khung tải.")
		}
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		if e = lock(tx, z); e != nil {
			return e
		}
		if e = requireUnit(tx.Exec("UPDATE units SET config=$1 WHERE id=$2", jsonstr(c), z)); e != nil {
			return e
		}
		_, e = tx.Exec("UPDATE drafts SET approved='',rev=rev+1,author=$2 WHERE unit=$1", z, u.ID)
		if e != nil {
			return e
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		audit(u.Login, z, "settings", z)
		return statusOK(w)
	})))
	m.HandleFunc("GET /api/users", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		return replyRows(w, "SELECT id,login,role,unit,units,boxes,disabled FROM users WHERE unit=$1 ORDER BY login", z)
	})))
	m.HandleFunc("POST /api/users", wrap(admin(saveUser)))
	m.HandleFunc("GET /api/audit", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		return replyRows(w, "SELECT actor,action,object,created FROM audit WHERE unit=$1 ORDER BY id DESC LIMIT 250", z)
	})))
}
func saveUser(w http.ResponseWriter, r *http.Request, u User, z string) error {
	if u.Role == "operator" {
		return denied()
	}
	var p struct {
		ID, Login, Password, Role string
		Units, Boxes              []string
		Disabled                  bool
	}
	if e := decode(r, &p); e != nil {
		return e
	}
	p.Login = strings.ToLower(strings.TrimSpace(p.Login))
	if p.Login == "" || !(p.Role == "super" || p.Role == "admin" || p.Role == "operator") {
		return bad("Kiểm tra tên đăng nhập và vai trò.")
	}
	if p.Role == "super" && u.Role != "super" {
		return denied()
	}
	if p.ID == u.ID && (p.Disabled || p.Role != u.Role) {
		return bad("Không thể tự khóa hoặc hạ quyền tài khoản đang dùng.")
	}
	for _, v := range p.Units {
		var ok bool
		e := db.QueryRow("WITH RECURSIVE sub(id) AS (SELECT id FROM units WHERE parent=$1 UNION ALL SELECT a.id FROM units a JOIN sub s ON a.parent=s.id) SELECT EXISTS(SELECT 1 FROM sub WHERE id=$2)", z, v).Scan(&ok)
		if e != nil || !ok || !u.scope(v) {
			return denied()
		}
	}
	for _, v := range p.Boxes {
		var unit string
		if db.QueryRow("SELECT unit FROM devices WHERE id=$1 AND NOT revoked", v).Scan(&unit) != nil || !u.scope(unit) || (unit != z && !has(p.Units, unit)) {
			return denied()
		}
	}
	if p.Units == nil {
		p.Units = []string{}
	}
	if p.Boxes == nil {
		p.Boxes = []string{}
	}
	var pass string
	if p.Password != "" {
		if len(p.Password) < 12 || len(p.Password) > 72 {
			return bad("Mật khẩu cần 12–72 byte.")
		}
		b, e := bcrypt.GenerateFromPassword([]byte(p.Password), bcrypt.DefaultCost)
		if e != nil {
			return e
		}
		pass = string(b)
	}
	tx, e := db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if p.ID == "" {
		if pass == "" {
			return bad("Nhập mật khẩu.")
		}
		p.ID = id()
		// A missing unit produces no row, even if the login is already taken.
		e = requireUnit(tx.Exec(`INSERT INTO users(id,login,role,password,unit,units,boxes,disabled)
			SELECT $1,$2,$3,$4,id,$6,$7,$8 FROM units WHERE id=$5`,
			p.ID, p.Login, p.Role, pass, z, jsonstr(p.Units), jsonstr(p.Boxes), p.Disabled))
	} else {
		var old string
		if e = tx.QueryRow("SELECT role FROM users WHERE id=$1 AND unit=$2 FOR UPDATE", p.ID, z).Scan(&old); e != nil {
			return e
		}
		if old == "super" && u.Role != "super" {
			return denied()
		}
		_, e = tx.Exec("UPDATE users SET login=$2,role=$3,password=COALESCE(NULLIF($4,''),password),units=$5,boxes=$6,disabled=$7 WHERE id=$1", p.ID, p.Login, p.Role, pass, jsonstr(p.Units), jsonstr(p.Boxes), p.Disabled)
		if e == nil {
			_, e = tx.Exec("DELETE FROM sessions WHERE owner_id=$1", p.ID)
		}
	}
	if e != nil {
		var pe *pq.Error
		if errors.As(e, &pe) {
			switch {
			case pe.Code == "23505" && pe.Constraint == "users_login_key":
				return bad("Tên đăng nhập đã được dùng.")
			case pe.Code == "23503" && pe.Constraint == "users_unit_fkey":
				// The unit was deleted concurrently with the insert.
				return errUnitNotFound
			}
		}
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	audit(u.Login, z, "save_user", p.ID)
	return statusOK(w)
}
