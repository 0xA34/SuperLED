package main

import (
	"database/sql"
	"encoding/csv"
	"fmt"
	"github.com/lib/pq"
	"net"
	"net/http"
	"net/smtp"
	"os"
	"strings"
	"time"
)

type Event struct {
	ID, Media, Campaign, Outcome string
	Version, Started, Played     int64
}

func registerOps(m *http.ServeMux) {
	m.HandleFunc("GET /api/incidents", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		return replyRows(w, "SELECT i.id,d.name,i.box,i.cause,i.opened,i.closed,i.sent,d.seen FROM incidents i JOIN devices d ON d.id=i.box WHERE d.unit=$1 AND ($2 OR d.id=ANY($3)) ORDER BY i.id DESC LIMIT 200", z, u.Role != "operator", pq.Array(u.Boxes))
	})))
	m.HandleFunc("GET /api/notices", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		return replyRows(w, "SELECT n.*,d.name AS device,m.name AS title FROM notices n JOIN devices d ON d.id=n.box JOIN media m ON m.id=n.media WHERE d.unit=$1 AND ($2 OR d.id=ANY($3)) ORDER BY n.until_ms DESC LIMIT 200", z, u.Role != "operator", pq.Array(u.Boxes))
	})))
	m.HandleFunc("POST /api/notices", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		var p struct {
			Box, Media string
			Until      int64
		}
		if e := decode(r, &p); e != nil {
			return e
		}
		if !u.box(p.Box) || !validBox(p.Box, z) {
			return denied()
		}
		if p.Until <= time.Now().UnixMilli() {
			return bad("Thời điểm kết thúc phải ở tương lai.")
		}
		if _, e := fileMeta(z, p.Media); e != nil {
			return e
		}
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		if e = lock(tx, p.Box); e != nil {
			return e
		}
		_, e = tx.Exec("UPDATE notices SET cancelled=true WHERE box=$1 AND NOT cancelled", p.Box)
		if e != nil {
			return e
		}
		n := id()
		_, e = tx.Exec("INSERT INTO notices(id,box,media,until_ms) VALUES($1,$2,$3,$4)", n, p.Box, p.Media, p.Until)
		if e != nil {
			return e
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		audit(u.Login, z, "notice", n)
		return send(w, M{"id": n})
	})))
	m.HandleFunc("DELETE /api/notices/{id}", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		v := r.PathValue("id")
		res, e := db.Exec("UPDATE notices SET cancelled=true WHERE id=$1 AND box IN (SELECT id FROM devices WHERE unit=$2 AND ($3 OR id=ANY($4)))", v, z, u.Role != "operator", pq.Array(u.Boxes))
		if e != nil {
			return e
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return missing()
		}
		audit(u.Login, z, "cancel_notice", v)
		return statusOK(w)
	})))
	m.HandleFunc("GET /api/box/notice", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		var n, mid string
		var until int64
		var f File
		e := db.QueryRow("SELECT n.id,n.media,n.until_ms,m.id,m.name,m.kind,m.sha,m.bytes,m.valid_from,m.valid_until,m.tag,m.seconds FROM notices n JOIN media m ON m.id=n.media WHERE box=$1 AND NOT cancelled AND until_ms>$2 ORDER BY until_ms DESC LIMIT 1", b, time.Now().UnixMilli()).Scan(&n, &mid, &until, &f.ID, &f.Name, &f.Kind, &f.SHA, &f.Bytes, &f.ValidFrom, &f.ValidUntil, &f.Tag, &f.Seconds)
		if e == sql.ErrNoRows {
			return send(w, M{})
		}
		if e != nil {
			return e
		}
		return send(w, M{"id": n, "until": until, "file": f})
	})))
	m.HandleFunc("POST /api/box/notice", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		var p struct{ ID, State string }
		if e := decode(r, &p); e != nil {
			return e
		}
		if !has([]string{"received", "playing", "ended"}, p.State) {
			return bad("Trạng thái không hợp lệ.")
		}
		_, e := db.Exec("UPDATE notices SET status=$3 WHERE id=$1 AND box=$2", p.ID, b, p.State)
		if e != nil {
			return e
		}
		return statusOK(w)
	})))
	m.HandleFunc("POST /api/box/events", wrap(device(func(w http.ResponseWriter, r *http.Request, b, z string) error {
		var batch []Event
		if e := decode(r, &batch); e != nil {
			return e
		}
		if len(batch) > 250 {
			return bad("Lô quá lớn.")
		}
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		for _, v := range batch {
			if v.ID == "" || len(v.ID) > 100 || v.Started <= 0 || v.Played < 0 || !has([]string{"complete", "unknown", "error", "interrupted"}, v.Outcome) {
				return bad("Lượt phát không hợp lệ.")
			}
			_, e = tx.Exec("INSERT INTO events(box,event_id,media,campaign,version,started,played,outcome) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(box,event_id) DO UPDATE SET played=GREATEST(events.played,excluded.played),outcome=CASE WHEN events.outcome='unknown' THEN excluded.outcome ELSE events.outcome END,synced=now()", b, v.ID, v.Media, v.Campaign, v.Version, v.Started, v.Played, v.Outcome)
			if e != nil {
				return e
			}
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		return statusOK(w)
	})))
	m.HandleFunc("GET /api/events", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		q := r.URL.Query()
		list, e := rows("SELECT e.event_id,d.name AS box,e.box AS device_id,e.media,COALESCE(m.name,e.media) AS title,e.campaign,e.version,e.started,e.played,e.outcome,e.synced FROM events e JOIN devices d ON e.box=d.id LEFT JOIN media m ON m.id=e.media AND m.unit=d.unit WHERE d.unit=$1 AND ($2 OR d.id=ANY($3)) AND ($4='' OR d.id=$4) AND ($5='' OR e.media=$5) AND ($6='' OR e.campaign=$6) AND e.started>=COALESCE(NULLIF($7,'')::bigint,0) AND e.started<=COALESCE(NULLIF($8,'')::bigint,9223372036854775807) ORDER BY e.started DESC LIMIT 50000", z, u.Role != "operator", pq.Array(u.Boxes), q.Get("box"), q.Get("media"), q.Get("campaign"), q.Get("from"), q.Get("until"))
		if e != nil {
			return e
		}
		if q.Get("csv") != "1" {
			return send(w, list)
		}
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", "attachment; filename=luot-phat.csv")
		fmt.Fprint(w, "\ufeff")
		c := csv.NewWriter(w)
		keys := []string{"event_id", "box", "device_id", "media", "title", "campaign", "version", "started", "played", "outcome", "synced"}
		c.Write(keys)
		for _, row := range list {
			fields := []string{}
			for _, k := range keys {
				s := fmt.Sprint(row[k])
				if k == "started" {
					s = time.UnixMilli(int64(row[k].(float64))).UTC().Format(time.RFC3339)
				}
				if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
					s = "'" + s
				}
				fields = append(fields, s)
			}
			c.Write(fields)
		}
		c.Flush()
		return c.Error()
	})))
}
func incident(box, cause string, open bool) {
	if open {
		_, _ = db.Exec("INSERT INTO incidents(box,cause) VALUES($1,$2) ON CONFLICT DO NOTHING", box, cause)
	} else {
		_, _ = db.Exec("UPDATE incidents SET closed=now() WHERE box=$1 AND cause=$2 AND closed IS NULL", box, cause)
	}
}
func incidentsLoop() {
	for {
		checkIncidents()
		time.Sleep(3 * time.Second)
	}
}
func checkIncidents() {
	rs, e := rows("SELECT d.id,d.unit,d.revoked,d.seen IS NOT NULL AND d.seen>now()-interval '33 seconds' AS online,d.status,COALESCE((SELECT max(id) FROM manifests WHERE box=d.id),0) AS assigned FROM devices d")
	if e != nil {
		return
	}
	for _, v := range rs {
		b, z := v["id"].(string), v["unit"].(string)
		online := v["online"].(bool)
		revoked := v["revoked"].(bool)
		incident(b, "offline", !online && !revoked)
		pending := false
		if online && !revoked && v["assigned"].(float64) > 0 {
			st, _ := v["status"].(map[string]any)
			a, _ := st["Active"].(float64)
			if a < v["assigned"].(float64) {
				m, e := manifest(b, z)
				if e == nil {
					loc, _ := time.LoadLocation(m.Config.Zone)
					pending = winner(m.Plan, b, time.Now().In(loc)) != nil || m.Plan.Fallback != ""
				}
			}
		}
		incident(b, "late", pending)
	}
	if os.Getenv("SMTP_ADDR") == "" {
		return
	}
	queue, e := rows("SELECT i.id,i.closed IS NOT NULL AS closed,i.cause,d.name,d.unit,u.name AS unitname,i.opened FROM incidents i JOIN devices d ON d.id=i.box JOIN units u ON u.id=d.unit WHERE (i.closed IS NULL AND NOT i.sent AND i.opened+COALESCE((u.config->>'EmailDelay')::int,300)*interval '1 second'<=now()) OR (i.closed IS NOT NULL AND i.sent AND NOT i.recovered) ORDER BY i.id LIMIT 100")
	if e != nil {
		return
	}
	for _, v := range queue {
		z := v["unit"].(string)
		c, e := cfg(z)
		if e != nil || c.Email == "" {
			continue
		}
		closed := v["closed"].(bool)
		label := "ALERT"
		if closed {
			label = "RECOVERY"
		}
		addr := os.Getenv("SMTP_ADDR")
		host, _, _ := net.SplitHostPort(addr)
		var auth smtp.Auth
		if user := os.Getenv("SMTP_USER"); user != "" {
			auth = smtp.PlainAuth("", user, os.Getenv("SMTP_PASSWORD"), host)
		}
		from := env("SMTP_FROM", "led@localhost")
		msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: LED Control %s\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n%s / %s — %s (%s)", from, c.Email, label, v["unitname"], v["name"], v["cause"], v["opened"])
		if smtp.SendMail(addr, auth, from, []string{c.Email}, []byte(msg)) == nil {
			field := "sent"
			if closed {
				field = "recovered"
			}
			_, _ = db.Exec("UPDATE incidents SET "+field+"=true WHERE id=$1", int64(v["id"].(float64)))
		}
	}
}
