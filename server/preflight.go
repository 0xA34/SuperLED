package main

import (
	"encoding/json"
	"net/http"
	"time"
)

func preflight(w http.ResponseWriter, r *http.Request, u User, z string) error {
	warnings := []string{}
	c, e := cfg(z)
	if e != nil {
		return e
	}
	loc, e := time.LoadLocation(c.Zone)
	if e != nil {
		return e
	}
	now := time.Now().In(loc)
	if windowOpen(c, now) {
		return send(w, M{"warnings": warnings})
	}
	next := now.Truncate(time.Minute)
	for i := 0; i <= 24*60+60; i++ {
		if windowOpen(c, next) {
			break
		}
		next = next.Add(time.Minute)
	}
	var raw []byte
	if e = db.QueryRow("SELECT body FROM drafts WHERE unit=$1", z).Scan(&raw); e != nil {
		return send(w, M{"warnings": warnings})
	}
	var plan Plan
	if e = json.Unmarshal(raw, &plan); e != nil {
		return e
	}
	m, e := snapshot(z, plan)
	if e != nil {
		return e
	}
	ds, e := rows("SELECT id,name,status FROM devices WHERE unit=$1 AND NOT revoked", z)
	if e != nil {
		return e
	}
	for _, v := range ds {
		b := v["id"].(string)
		if !u.box(b) {
			continue
		}
		given := forBox(m, b)
		old := Manifest{}
		st, _ := v["status"].(map[string]any)
		av, _ := st["Active"].(float64)
		if av > 0 && db.QueryRow("SELECT body FROM manifests WHERE id=$1 AND box=$2", int64(av), b).Scan(&raw) == nil {
			json.Unmarshal(raw, &old)
		}
		missing := map[string]bool{}
		for i, f := range given.Files {
			missing[i] = old.Files[i].SHA != f.SHA
		}
		for t := now; t.Before(next); t = t.Add(time.Minute) {
			s := winner(given.Plan, b, t)
			need := missing[given.Plan.Fallback]
			if s != nil {
				need = false
				for _, l := range given.Plan.Lists {
					if l.ID == s.List {
						for _, item := range l.Items {
							if missing[item.Media] {
								need = true
								break
							}
						}
					}
				}
			}
			if need {
				warnings = append(warnings, v["name"].(string)+" cần nội dung mới trước khi mở tải lúc "+next.Format("15:04 02/01"))
				break
			}
		}
	}
	return send(w, M{"warnings": warnings})
}
