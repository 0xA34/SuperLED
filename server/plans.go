package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"time"
)

type Item struct {
	Media   string
	Seconds int
}
type List struct {
	ID, Name string
	Items    []Item
}
type Slot struct {
	Group                                        string   `json:",omitempty"`
	GroupBoxes                                   []string `json:",omitempty"`
	GroupName                                    string   `json:",omitempty"`
	ID, Name, Box, List, Start, End, First, Last string
	Days                                         []int
	Priority                                     int
}
type Plan struct {
	Lists    []List
	Slots    []Slot
	Fallback string
}
type File struct {
	ID, Name, Kind, SHA, Tag     string
	Bytes, ValidFrom, ValidUntil int64
	Seconds                      float64
}
type Manifest struct {
	Version int64
	Config  Config
	Plan    Plan
	Files   map[string]File
}

func emptyPlan() Plan { return Plan{[]List{}, []Slot{}, ""} }
func minute(s string) int {
	t, e := time.Parse("15:04", s)
	if e != nil {
		return -1
	}
	return 60*t.Hour() + t.Minute()
}
func date(s string, end bool) (time.Time, bool) {
	if s == "" {
		if end {
			s = "9998-12-31"
		} else {
			s = "1900-01-01"
		}
	}
	t, e := time.Parse("2006-01-02", s)
	return t, e == nil
}
func dayOK(s Slot, t time.Time) bool {
	v := (int(t.Weekday())+6)%7 + 1
	for _, d := range s.Days {
		if v == d {
			return true
		}
	}
	return false
}
func meets(a, b Slot) bool {
	if a.Priority != b.Priority || !shareTarget(a, b) {
		return false
	}
	as, _ := date(a.First, false)
	ae, _ := date(a.Last, true)
	bs, _ := date(b.First, false)
	be, _ := date(b.Last, true)
	a0, a1, b0, b1 := minute(a.Start), minute(a.End), minute(b.Start), minute(b.End)
	if a1 < a0 {
		a1 += 1440
	}
	if b1 < b0 {
		b1 += 1440
	}
	for shift := -1; shift <= 1; shift++ {
		if a0 >= b1+1440*shift || b0+1440*shift >= a1 {
			continue
		}
		lo, hi := as, ae
		if q := bs.AddDate(0, 0, -shift); q.After(lo) {
			lo = q
		}
		if q := be.AddDate(0, 0, -shift); q.Before(hi) {
			hi = q
		}
		for i := 0; i < 7; i++ {
			t := lo.AddDate(0, 0, i)
			if t.After(hi) {
				break
			}
			if dayOK(a, t) && dayOK(b, t.AddDate(0, 0, shift)) {
				return true
			}
		}
	}
	return false
}
func active(s Slot, t time.Time) bool {
	n := 60*t.Hour() + t.Minute()
	a, b := minute(s.Start), minute(s.End)
	if a < b {
		if n < a || n >= b {
			return false
		}
	} else if n < b {
		t = t.AddDate(0, 0, -1)
	} else if n < a {
		return false
	}
	day := t.Format("2006-01-02")
	return (s.First == "" || day >= s.First) && (s.Last == "" || day <= s.Last) && dayOK(s, t)
}
func winner(p Plan, box string, t time.Time) *Slot {
	var top *Slot
	for i := range p.Slots {
		s := &p.Slots[i]
		if s.appliesTo(box) && active(*s, t) && (top == nil || s.Priority > top.Priority || s.Priority == top.Priority && (s.Box != "" || s.Group != "")) {
			top = s
		}
	}
	return top
}
func validate(z string, p Plan) error {
	if len(p.Slots) > 400 || len(p.Lists) > 400 {
		return bad("Tối đa 400 lịch hoặc playlist mỗi đơn vị.")
	}
	lists := map[string]bool{}
	ids := map[string]bool{}
	for _, v := range p.Lists {
		if v.ID == "" || v.Name == "" || lists[v.ID] || len(v.Items) == 0 {
			return bad("Mỗi playlist cần tên, mã riêng và ít nhất một mục.")
		}
		lists[v.ID] = true
		for _, i := range v.Items {
			if i.Media == "" || i.Seconds <= 0 || i.Seconds > 86400 {
				return bad("Kiểm tra media và thời lượng ảnh.")
			}
		}
	}
	for i, s := range p.Slots {
		a, ok := date(s.First, false)
		b, ok2 := date(s.Last, true)
		if !ok || !ok2 || a.After(b) || s.ID == "" || ids[s.ID] || s.Name == "" || !lists[s.List] || minute(s.Start) < 0 || minute(s.End) < 0 || s.Start == s.End || len(s.Days) == 0 {
			return bad("Kiểm tra tên lịch, playlist, khoảng ngày, thứ và khung giờ.")
		}
		ids[s.ID] = true
		for _, d := range s.Days {
			if d < 1 || d > 7 {
				return bad("Thứ trong tuần không hợp lệ.")
			}
		}
		if s.Group != "" && (s.Box != "" || len(s.GroupBoxes) == 0) {
			return bad("Lịch “" + s.Name + "” cần một nhóm cùng đơn vị có ít nhất một màn hình và không được chọn thêm Box riêng.")
		}
		if s.Box != "" && !validBox(s.Box, z) {
			return bad("Thiết bị ngoài đơn vị hoặc đã thu hồi.")
		}
		for _, other := range p.Slots[:i] {
			if meets(other, s) {
				return bad("Trùng giờ và mức ưu tiên giữa “" + other.Name + "” và “" + s.Name + "”.")
			}
		}
	}
	return nil
}
func fileMeta(z, mid string) (File, error) {
	var f File
	var archived bool
	e := db.QueryRow(`SELECT id,name,kind,sha,tag,bytes,valid_from,valid_until,seconds,archived
		FROM media WHERE unit=$1 AND id=$2 AND (state='ready' OR archived)`, z, mid).
		Scan(&f.ID, &f.Name, &f.Kind, &f.SHA, &f.Tag, &f.Bytes, &f.ValidFrom, &f.ValidUntil, &f.Seconds, &archived)
	if e == sql.ErrNoRows {
		return File{}, bad("Media chưa sẵn sàng hoặc ngoài đơn vị.")
	}
	if e != nil {
		return File{}, e
	}
	if archived {
		return File{}, bad(fmt.Sprintf("Tệp “%s” (ID %s) đã được lưu trữ. Hãy chọn tệp khác.", f.Name, f.ID))
	}
	return f, nil
}

// A draft can contain references archived after its last save. Let unrelated
// edits and incremental repairs proceed, but never add an unavailable reference.
// Publishing still requires a complete, valid snapshot.
func validateDraft(z string, previous, next Plan) error {
	if e := validate(z, next); e != nil {
		return e
	}
	previousItems := map[string]map[string]bool{}
	for _, list := range previous.Lists {
		previousItems[list.ID] = map[string]bool{}
		for _, item := range list.Items {
			previousItems[list.ID][item.Media] = true
		}
	}
	for _, list := range next.Lists {
		for _, item := range list.Items {
			if !previousItems[list.ID][item.Media] {
				if _, e := fileMeta(z, item.Media); e != nil {
					return e
				}
			}
		}
	}
	if next.Fallback != "" && next.Fallback != previous.Fallback {
		_, e := fileMeta(z, next.Fallback)
		return e
	}
	return nil
}

func planUsesMedia(p Plan, mid string) bool {
	if p.Fallback == mid {
		return true
	}
	for _, list := range p.Lists {
		for _, item := range list.Items {
			if item.Media == mid {
				return true
			}
		}
	}
	return false
}
func snapshot(z string, p Plan) (Manifest, error) {
	c, e := cfg(z)
	m := Manifest{Config: c, Plan: p, Files: map[string]File{}}
	if e != nil {
		return m, e
	}
	if e = resolveGroupTargets(db, z, p); e != nil {
		return m, e
	}
	if e = validate(z, p); e != nil {
		return m, e
	}
	ids := []string{p.Fallback}
	for _, l := range p.Lists {
		for _, it := range l.Items {
			ids = append(ids, it.Media)
		}
	}
	for _, v := range ids {
		if v == "" {
			continue
		}
		if _, ok := m.Files[v]; ok {
			continue
		}
		f, e := fileMeta(z, v)
		if e != nil {
			return m, e
		}
		m.Files[v] = f
	}
	return m, nil
}
func forBox(m Manifest, box string) Manifest {
	out := m
	out.Plan = emptyPlan()
	out.Plan.Fallback = m.Plan.Fallback
	used := map[string]bool{}
	files := map[string]bool{m.Plan.Fallback: true}
	for _, s := range m.Plan.Slots {
		if s.appliesTo(box) {
			// Keep the existing Android manifest contract and omit all other Box IDs.
			if s.Group != "" {
				s.Box, s.Group, s.GroupName, s.GroupBoxes = box, "", "", nil
			}
			out.Plan.Slots = append(out.Plan.Slots, s)
			used[s.List] = true
		}
	}
	for _, l := range m.Plan.Lists {
		if used[l.ID] {
			out.Plan.Lists = append(out.Plan.Lists, l)
			for _, i := range l.Items {
				files[i.Media] = true
			}
		}
	}
	out.Files = map[string]File{}
	for f := range files {
		if v, ok := m.Files[f]; ok {
			out.Files[f] = v
		}
	}
	return out
}
func deliver(tx *sql.Tx, m Manifest, box string, pub int64) error {
	b := forBox(m, box)
	_, e := tx.Exec("INSERT INTO manifests(box,publication,body) VALUES($1,$2,$3)", box, pub, jsonstr(b))
	return e
}
func restrictedEdit(u User, old, next Plan) bool {
	if u.Role != "operator" {
		return true
	}
	if old.Fallback != next.Fallback {
		return false
	}
	protected := func(p Plan) string {
		locked := []Slot{}
		ids := map[string]bool{}
		for _, s := range p.Slots {
			allowed := s.Box != "" && u.box(s.Box)
			if s.Group != "" {
				allowed = u.canUseGroup(s.GroupBoxes)
			}
			if !allowed {
				locked = append(locked, s)
				ids[s.List] = true
			}
		}
		data := map[string]List{}
		for _, l := range p.Lists {
			if ids[l.ID] {
				data[l.ID] = l
			}
		}
		return jsonstr([]any{locked, data})
	}
	return protected(old) == protected(next)
}
func currentDraft(tx *sql.Tx, z string) (Plan, int64, string, string, string, error) {
	p := emptyPlan()
	var raw []byte
	var rev int64
	var author, approver, fp string
	e := tx.QueryRow("SELECT body,rev,author,approved,fingerprint FROM drafts WHERE unit=$1 FOR UPDATE", z).Scan(&raw, &rev, &author, &approver, &fp)
	if e == sql.ErrNoRows {
		return p, 0, "", "", "", nil
	}
	if e == nil {
		e = json.Unmarshal(raw, &p)
	}
	return p, rev, author, approver, fp, e
}
func planAction(w http.ResponseWriter, r *http.Request, u User, z string) error {
	var input struct {
		Rev    int64
		Body   Plan
		Reason string
	}
	if e := decode(r, &input); e != nil {
		return e
	}
	action := r.PathValue("action")
	tx, e := db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = lock(tx, z); e != nil {
		return e
	}
	p, rev, author, approved, fp, e := currentDraft(tx, z)
	if e != nil {
		return e
	}
	if input.Rev != rev {
		return problem{409, "Bản nháp vừa thay đổi. Tải lại trước khi lưu."}
	}
	if action == "save" {
		// Keep the targets the editor saw to detect a membership change before
		// a group is referenced by its first draft. Never use them for access.
		submitted := slices.Clone(input.Body.Slots)
		if e = resolveGroupTargets(tx, z, p, input.Body); e != nil {
			return e
		}
		if !restrictedEdit(u, p, input.Body) {
			return denied()
		}
		if e = validateDraft(z, p, input.Body); e != nil {
			return e
		}
		for i := range input.Body.Slots {
			s := &input.Body.Slots[i]
			if s.Group != "" && len(submitted[i].GroupBoxes) > 0 && !slices.Equal(submitted[i].GroupBoxes, s.GroupBoxes) {
				return problem{409, "Thành viên nhóm đã thay đổi. Hãy mở lại lịch và kiểm tra các màn hình."}
			}
			s.GroupBoxes, s.GroupName = nil, ""
		}
		_, e = tx.Exec("INSERT INTO drafts(unit,rev,body,author) VALUES($1,$2,$3,$4) ON CONFLICT(unit) DO UPDATE SET rev=excluded.rev,body=excluded.body,author=excluded.author,approved='',reason='',fingerprint=''", z, rev+1, jsonstr(input.Body), u.ID)
	} else {
		if rev == 0 {
			return bad("Hãy lưu bản nháp trước.")
		}
		if u.Role == "operator" {
			return denied()
		}
		man, err := snapshot(z, p)
		if err != nil {
			return err
		}
		bb, err := rows("SELECT id FROM devices WHERE unit=$1 AND NOT revoked ORDER BY id", z)
		if err != nil {
			return err
		}
		signature := hash(jsonstr(man) + jsonstr(bb))
		switch action {
		case "approve":
			if author == u.ID {
				return bad("Cần một quản trị viên khác người soạn duyệt bản này.")
			}
			_, e = tx.Exec("UPDATE drafts SET approved=$2,fingerprint=$3,reason='' WHERE unit=$1", z, u.ID, signature)
		case "reject":
			if input.Reason == "" {
				return bad("Nhập lý do trả lại bản nháp.")
			}
			_, e = tx.Exec("UPDATE drafts SET approved='',fingerprint='',reason=$2 WHERE unit=$1", z, input.Reason)
		case "publish":
			if man.Config.Review && (approved == "" || fp != signature) {
				return bad("Phải duyệt lại đúng bản nháp và phạm vi thiết bị hiện tại.")
			}
			var pid int64
			e = tx.QueryRow("INSERT INTO publications(unit,rev,body) VALUES($1,$2,$3) RETURNING id", z, rev, jsonstr(man)).Scan(&pid)
			if e == nil {
				for _, b := range bb {
					if e = deliver(tx, man, b["id"].(string), pid); e != nil {
						break
					}
				}
			}
		default:
			return missing()
		}
	}
	if e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	audit(u.Login, z, action, fmt.Sprintf("v%d %s", input.Rev, input.Reason))
	return statusOK(w)
}
func registerPlans(m *http.ServeMux) {
	m.HandleFunc("GET /api/preflight", wrap(admin(preflight)))
	m.HandleFunc("POST /api/plans/{action}", wrap(admin(planAction)))
	m.HandleFunc("GET /api/plans", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		p := emptyPlan()
		var b []byte
		var rev int64
		var a, ap, reason string
		e := db.QueryRow("SELECT body,rev,author,approved,reason FROM drafts WHERE unit=$1", z).Scan(&b, &rev, &a, &ap, &reason)
		if e != nil && e != sql.ErrNoRows {
			return e
		}
		if len(b) > 0 {
			if e = json.Unmarshal(b, &p); e != nil {
				return e
			}
		}
		var live Manifest
		var pub int64
		e = db.QueryRow("SELECT id,body FROM publications WHERE unit=$1 ORDER BY id DESC LIMIT 1", z).Scan(&pub, &b)
		if e == nil {
			json.Unmarshal(b, &live)
		} else if e != sql.ErrNoRows {
			return e
		}
		if e = resolveGroupTargets(db, z, p); e != nil {
			return e
		}
		hideGroupDetails(p, u)
		hideGroupDetails(live.Plan, u)
		return send(w, M{"body": p, "rev": rev, "author": a, "approved": ap, "reason": reason, "live": live.Plan, "publication": pub})
	})))
	m.HandleFunc("GET /api/preview", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		box := r.URL.Query().Get("box")
		if !u.box(box) || !validBox(box, z) {
			return denied()
		}
		t, e := time.Parse(time.RFC3339, r.URL.Query().Get("at"))
		if e != nil {
			return bad("Giờ xem trước không hợp lệ.")
		}
		var b []byte
		var m Manifest
		var ver int64
		e = db.QueryRow("SELECT id,body FROM manifests WHERE box=$1 ORDER BY id DESC LIMIT 1", box).Scan(&ver, &b)
		if e == sql.ErrNoRows {
			return send(w, M{"version": 0, "slot": nil})
		}
		if e != nil {
			return e
		}
		json.Unmarshal(b, &m)
		loc, _ := time.LoadLocation(m.Config.Zone)
		return send(w, M{"version": ver, "slot": winner(m.Plan, box, t.In(loc)), "fallback": m.Plan.Fallback})
	})))
}
