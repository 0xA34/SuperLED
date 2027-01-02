package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/gorilla/websocket"
	"github.com/lib/pq"
	"net/http"
	"time"
)

var unmarshal = json.Unmarshal
var upgrader = websocket.Upgrader{HandshakeTimeout: 5 * time.Second}

type Meta struct{ Name, IP, SDK, Hardware, Size string }
type Pair struct {
	Code, Proof string
	Expires     int64
}

func newPair(meta Meta) (Pair, error) {
	var p Pair
	if meta.Name == "" || len(meta.Name) > 150 || len(jsonstr(meta)) > 2048 {
		return p, bad("Thông tin nhận diện Box không hợp lệ.")
	}
	for i := 0; i < 10; i++ {
		p = Pair{fmt.Sprintf("%06d", digit(1000000)), id() + id(), time.Now().Add(5 * time.Minute).UnixMilli()}
		res, e := db.Exec("INSERT INTO pairs(code,proof,meta,expires) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", p.Code, hash(p.Proof), jsonstr(meta), time.UnixMilli(p.Expires))
		if e != nil {
			return p, e
		}
		if n, _ := res.RowsAffected(); n == 1 {
			return p, nil
		}
	}
	return p, bad("Vui lòng ghép lại.")
}
func finishPair(code, proof string) (M, error) {
	tx, e := db.Begin()
	if e != nil {
		return nil, e
	}
	defer tx.Rollback()
	var box sql.NullString
	var used bool
	e = tx.QueryRow("SELECT box,delivered FROM pairs WHERE code=$1 AND proof=$2 AND expires>now() FOR UPDATE", code, hash(proof)).Scan(&box, &used)
	if e != nil || used {
		return nil, problem{410, "Mã đã dùng hoặc hết hạn."}
	}
	if !box.Valid {
		return M{"pending": true}, nil
	}
	tok := id() + id()
	res, e := tx.Exec("UPDATE devices SET token_hash=$2 WHERE id=$1 AND NOT revoked", box.String, hash(tok))
	if e != nil {
		return nil, e
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return nil, denied()
	}
	_, e = tx.Exec("UPDATE pairs SET delivered=true WHERE code=$1", code)
	if e != nil {
		return nil, e
	}
	if e = tx.Commit(); e != nil {
		return nil, e
	}
	return M{"id": box.String, "token": tok}, nil
}
func claim(w http.ResponseWriter, r *http.Request, u User, z string) error {
	if u.Role == "operator" {
		return denied()
	}
	var p struct{ Code, Name string }
	if e := decode(r, &p); e != nil {
		return e
	}
	if !rate("claim"+u.ID, 25, time.Minute) {
		return problem{429, "Thử lại sau một phút."}
	}
	tx, e := db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = lock(tx, z); e != nil {
		return e
	}
	var raw []byte
	e = tx.QueryRow("SELECT meta FROM pairs WHERE code=$1 AND expires>now() AND box IS NULL FOR UPDATE", p.Code).Scan(&raw)
	if e != nil {
		return bad("Mã đã dùng, sai hoặc hết hạn.")
	}
	var meta Meta
	json.Unmarshal(raw, &meta)
	if p.Name == "" {
		p.Name = meta.Name
	}
	box := id()
	_, e = tx.Exec("INSERT INTO devices(id,name,unit,meta,token_hash) VALUES($1,$2,$3,$4,$5)", box, p.Name, z, string(raw), hash(id()))
	if e != nil {
		return e
	}
	_, e = tx.Exec("UPDATE pairs SET box=$1 WHERE code=$2", box, p.Code)
	if e != nil {
		return e
	}
	var b []byte
	var pub int64
	e = tx.QueryRow("SELECT id,body FROM publications WHERE unit=$1 ORDER BY id DESC LIMIT 1", z).Scan(&pub, &b)
	if e == nil {
		var man Manifest
		if e = json.Unmarshal(b, &man); e != nil {
			return e
		}
		if e = deliver(tx, man, box, pub); e != nil {
			return e
		}
	} else if e != sql.ErrNoRows {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	audit(u.Login, z, "pair", box)
	return send(w, M{"id": box})
}

type deviceHandler func(http.ResponseWriter, *http.Request, string, string) error

func device(fn deviceHandler) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		var box, unit string
		if e := db.QueryRow("SELECT id,unit FROM devices WHERE token_hash=$1 AND NOT revoked", hash(bearer(r))).Scan(&box, &unit); e != nil {
			return unauth()
		}
		return fn(w, r, box, unit)
	}
}
func manifest(box, z string) (Manifest, error) {
	var b []byte
	var m Manifest
	var v int64
	e := db.QueryRow("SELECT id,body FROM manifests WHERE box=$1 ORDER BY id DESC LIMIT 1", box).Scan(&v, &b)
	if e == sql.ErrNoRows {
		c, e := cfg(z)
		return Manifest{Config: c, Plan: emptyPlan(), Files: map[string]File{}}, e
	}
	if e != nil {
		return m, e
	}
	if e = json.Unmarshal(b, &m); e != nil {
		return m, e
	}
	m.Version = v
	return m, nil
}
func wsPair(w http.ResponseWriter, r *http.Request) error {
	if !rate("pair"+ip(r), 15, time.Minute) {
		return problem{429, "Chờ một phút."}
	}
	c, e := upgrader.Upgrade(w, r, nil)
	if e != nil {
		return nil
	}
	defer c.Close()
	c.SetReadLimit(4096)
	c.SetReadDeadline(time.Now().Add(10 * time.Second))
	var meta Meta
	if c.ReadJSON(&meta) != nil {
		return nil
	}
	p, e := newPair(meta)
	if e != nil {
		return nil
	}
	c.SetWriteDeadline(time.Now().Add(3 * time.Second))
	if c.WriteJSON(p) != nil {
		return nil
	}
	for time.Now().UnixMilli() < p.Expires {
		select {
		case <-r.Context().Done():
			return nil
		case <-time.After(time.Second):
		}
		v, e := finishPair(p.Code, p.Proof)
		if e != nil {
			return nil
		}
		if _, ok := v["token"]; ok {
			c.SetWriteDeadline(time.Now().Add(3 * time.Second))
			_ = c.WriteJSON(v)
			return nil
		}
	}
	return nil
}
func registerDevices(m *http.ServeMux) {
	registerGroups(m)
	m.HandleFunc("GET /api/pair/pending", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		var count int
		if err := db.QueryRow("SELECT count(*) FROM pairs WHERE box IS NULL AND expires>now()").Scan(&count); err != nil {
			return err
		}
		return send(w, M{"count": count})
	})))
	m.HandleFunc("GET /api/pair/ws", wrap(wsPair))
	m.HandleFunc("POST /api/pair/start", wrap(func(w http.ResponseWriter, r *http.Request) error {
		if !rate("pair"+ip(r), 15, time.Minute) {
			return problem{429, "Chờ một phút."}
		}
		var v Meta
		if e := decode(r, &v); e != nil {
			return e
		}
		p, e := newPair(v)
		if e != nil {
			return e
		}
		return send(w, p)
	}))
	m.HandleFunc("POST /api/pair/poll", wrap(func(w http.ResponseWriter, r *http.Request) error {
		var p Pair
		if e := decode(r, &p); e != nil {
			return e
		}
		v, e := finishPair(p.Code, p.Proof)
		if e != nil {
			return e
		}
		return send(w, v)
	}))
	m.HandleFunc("POST /api/pair/inspect", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		if !rate("inspect"+u.ID, 25, time.Minute) {
			return problem{429, "Chờ một phút."}
		}
		var p Pair
		if e := decode(r, &p); e != nil {
			return e
		}
		var b json.RawMessage
		var expires time.Time
		if e := db.QueryRow("SELECT meta,expires FROM pairs WHERE code=$1 AND box IS NULL AND expires>now()", p.Code).Scan(&b, &expires); e != nil {
			return bad("Mã đã dùng, sai hoặc hết hạn.")
		}
		var meta M
		if e := json.Unmarshal(b, &meta); e != nil {
			return e
		}
		meta["Expires"] = expires.UTC().Format(time.RFC3339Nano)
		return send(w, meta)
	})))
	m.HandleFunc("POST /api/pair/claim", wrap(admin(claim)))
	m.HandleFunc("GET /api/devices", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		return replyRows(w, "SELECT d.id,d.name,d.meta,d.seen,d.revoked,d.status,COALESCE(d.seen>now()-interval '33 seconds' AND NOT d.revoked,false) AS online, COALESCE((SELECT max(id) FROM manifests WHERE box=d.id),0) AS assigned FROM devices d WHERE unit=$1 AND ($2 OR d.id=ANY($3)) ORDER BY d.name", z, u.Role != "operator", pq.Array(u.Boxes))
	})))
	m.HandleFunc("POST /api/devices/{id}/revoke", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		if u.Role == "operator" {
			return denied()
		}
		box := r.PathValue("id")
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		if e = lock(tx, z); e != nil {
			return e
		}
		res, e := tx.Exec("UPDATE devices SET revoked=true WHERE id=$1 AND unit=$2", box, z)
		if e != nil {
			return e
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return missing()
		}
		if e = removeGroupBox(tx, z, box, u.ID); e != nil {
			return e
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		audit(u.Login, z, "revoke", box)
		return statusOK(w)
	})))
	m.HandleFunc("GET /api/box/manifest", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		v, e := manifest(b, z)
		if e != nil {
			return e
		}
		return send(w, v)
	})))
	m.HandleFunc("POST /api/box/beat", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		var v struct {
			Active, Received, Free int64
			Playing, State, Error  string
		}
		if e := decode(r, &v); e != nil {
			return e
		}
		_, e := db.Exec("UPDATE devices SET seen=now(),status=$2 WHERE id=$1", b, jsonstr(v))
		if e != nil {
			return e
		}
		return send(w, M{"now": time.Now().UnixMilli()})
	})))
	m.HandleFunc("GET /api/box/file/{id}", wrap(device(streamMedia)))
	m.HandleFunc("GET /api/box/ws", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		c, e := upgrader.Upgrade(w, r, nil)
		if e != nil {
			return nil
		}
		defer c.Close()
		last := ""
		for {
			var active bool
			var version int64
			var notice string
			e := db.QueryRow("SELECT NOT d.revoked,COALESCE((SELECT max(id) FROM manifests WHERE box=d.id),0),COALESCE((SELECT id FROM notices WHERE box=d.id AND NOT cancelled AND until_ms>$2 ORDER BY until_ms DESC LIMIT 1),'') FROM devices d WHERE id=$1", b, time.Now().UnixMilli()).Scan(&active, &version, &notice)
			if e != nil || !active {
				return nil
			}
			s := fmt.Sprint(version, "/", notice)
			if last != s {
				last = s
				c.SetWriteDeadline(time.Now().Add(3 * time.Second))
				if c.WriteJSON(M{"version": version, "notice": notice}) != nil {
					return nil
				}
			}
			select {
			case <-r.Context().Done():
				return nil
			case <-time.After(3 * time.Second):
			}
			c.SetWriteDeadline(time.Now().Add(2 * time.Second))
			if c.WriteMessage(websocket.PingMessage, nil) != nil {
				return nil
			}
		}
	})))
}
