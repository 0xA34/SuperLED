package main

import (
	"database/sql"
	"errors"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/lib/pq"
)

type screenGroup struct {
	ID    string   `json:"id"`
	Unit  string   `json:"unit"`
	Name  string   `json:"name"`
	Rev   int64    `json:"rev"`
	Boxes []string `json:"boxes"`
}

type groupReader interface {
	Query(string, ...any) (*sql.Rows, error)
}

// Membership comes from the database, never from a slot supplied by the client.
func readGroups(q groupReader, z string) ([]screenGroup, error) {
	rs, err := q.Query(`SELECT g.id,g.name,g.rev,ARRAY(
  SELECT m.box FROM screen_group_members m JOIN devices d ON d.id=m.box AND d.unit=m.unit
  WHERE m.group_id=g.id AND NOT d.revoked ORDER BY m.box COLLATE "C")
  FROM screen_groups g WHERE g.unit=$1 ORDER BY lower(g.name),g.id`, z)
	if err != nil {
		return nil, err
	}
	defer rs.Close()
	groups := []screenGroup{}
	for rs.Next() {
		g := screenGroup{Unit: z}
		if err = rs.Scan(&g.ID, &g.Name, &g.Rev, pq.Array(&g.Boxes)); err != nil {
			return nil, err
		}
		groups = append(groups, g)
	}
	return groups, rs.Err()
}

func (u User) canUseGroup(boxes []string) bool {
	if u.Role != "operator" {
		return true
	}
	for _, b := range boxes {
		if !u.box(b) {
			return false
		}
	}
	return len(boxes) > 0
}

func registerGroups(m *http.ServeMux) {
	m.HandleFunc("GET /api/screen-groups", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		groups, err := readGroups(db, z)
		if err != nil {
			return err
		}
		visible := slices.DeleteFunc(groups, func(g screenGroup) bool { return !u.canUseGroup(g.Boxes) })
		return send(w, visible)
	})))
	for _, pattern := range []string{"POST /api/screen-groups", "PUT /api/screen-groups/{id}", "DELETE /api/screen-groups/{id}"} {
		m.HandleFunc(pattern, wrap(admin(changeGroup)))
	}
}

func changeGroup(w http.ResponseWriter, r *http.Request, u User, z string) error {
	if u.Role != "super" && u.Role != "admin" {
		return denied()
	}
	gid := r.PathValue("id")
	deleting := r.Method == http.MethodDelete
	var in struct {
		Name  string
		Boxes []string
		Rev   int64
	}
	if deleting {
		in.Rev = int64(num(r.URL.Query().Get("rev"), 0))
	} else {
		if err := decode(r, &in); err != nil {
			return err
		}
		in.Name = strings.TrimSpace(in.Name)
		if in.Name == "" || utf8.RuneCountInString(in.Name) > 100 || strings.ContainsRune(in.Name, 0) {
			return bad("Tên nhóm cần từ 1 đến 100 ký tự.")
		}
		if in.Boxes == nil {
			return bad("Hãy gửi danh sách màn hình của nhóm.")
		}
		slices.Sort(in.Boxes)
		in.Boxes = slices.Compact(in.Boxes)
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = lock(tx, z); err != nil {
		return err
	}
	var exists bool
	if err = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM units WHERE id=$1)", z).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return errUnitNotFound
	}
	var old screenGroup
	if gid != "" {
		groups, e := readGroups(tx, z)
		if e != nil {
			return e
		}
		for _, g := range groups {
			if g.ID == gid {
				old = g
				break
			}
		}
		if old.ID == "" {
			return problem{404, "Không tìm thấy nhóm màn hình."}
		}
		if old.Rev != in.Rev {
			return problem{409, "Nhóm đã thay đổi. Hãy tải lại trước khi tiếp tục."}
		}
	}
	if !deleting {
		var n int
		if err = tx.QueryRow("SELECT count(*) FROM devices WHERE unit=$1 AND NOT revoked AND id=ANY($2)", z, pq.Array(in.Boxes)).Scan(&n); err != nil {
			return err
		}
		if n != len(in.Boxes) {
			return bad("Có màn hình ngoài đơn vị, không tồn tại hoặc đã bị thu hồi.")
		}
	}
	var draft Plan
	used := false
	if gid != "" {
		draft, _, _, _, _, err = currentDraft(tx, z)
		if err != nil {
			return err
		}
		used = usesGroup(draft, gid)
		if used && (deleting || len(in.Boxes) == 0) {
			return problem{409, "Nhóm đang được dùng trong lịch nháp. Hãy đổi nhóm hoặc gỡ lịch trước."}
		}
	}
	action := "update_screen_group"
	switch {
	case deleting:
		action = "delete_screen_group"
		_, err = tx.Exec("DELETE FROM screen_groups WHERE unit=$1 AND id=$2", z, gid)
	case gid == "":
		action = "create_screen_group"
		gid = id()
		_, err = tx.Exec("INSERT INTO screen_groups(id,unit,name) VALUES($1,$2,$3)", gid, z, in.Name)
	default:
		_, err = tx.Exec("UPDATE screen_groups SET name=$3,rev=rev+1 WHERE unit=$1 AND id=$2", z, gid, in.Name)
	}
	if err != nil {
		var pe *pq.Error
		if errors.As(err, &pe) && pe.Code == "23505" && pe.Constraint == "screen_groups_unit_name" {
			return problem{409, "Tên nhóm đã được dùng trong đơn vị này."}
		}
		return err
	}
	if !deleting && !slices.Equal(old.Boxes, in.Boxes) {
		if _, err = tx.Exec("DELETE FROM screen_group_members WHERE unit=$1 AND group_id=$2", z, gid); err != nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO screen_group_members(unit,group_id,box) SELECT $1,$2,unnest($3::text[])", z, gid, pq.Array(in.Boxes)); err != nil {
			return err
		}
	}
	if used && (old.Name != in.Name || !slices.Equal(old.Boxes, in.Boxes)) {
		if err = resolveGroupTargets(tx, z, draft); err != nil {
			return err
		}
		for i, a := range draft.Slots {
			for _, b := range draft.Slots[:i] {
				if (a.Group == gid || b.Group == gid) && meets(a, b) {
					return problem{409, "Thay đổi nhóm làm trùng lịch “" + a.Name + "” và “" + b.Name + "”."}
				}
			}
		}
		if err = invalidateGroupDraft(tx, z, u.ID); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	audit(u.Login, z, action, gid)
	if deleting {
		return statusOK(w)
	}
	return send(w, screenGroup{ID: gid, Unit: z, Name: in.Name, Boxes: in.Boxes, Rev: old.Rev + 1})
}

func usesGroup(p Plan, gid string) bool {
	for _, s := range p.Slots {
		if s.Group == gid {
			return true
		}
	}
	return false
}

func invalidateGroupDraft(tx *sql.Tx, z, author string) error {
	_, err := tx.Exec("UPDATE drafts SET rev=rev+1,approved='',fingerprint='',author=$2,reason='' WHERE unit=$1", z, author)
	return err
}

// Called under the same per-unit lock as publication. A revoked device is
// removed from every group, while published manifests stay immutable.
func removeGroupBox(tx *sql.Tx, z, box, author string) error {
	rs, err := tx.Query(`WITH removed AS (
   DELETE FROM screen_group_members WHERE unit=$1 AND box=$2 RETURNING group_id
 ) UPDATE screen_groups SET rev=rev+1 WHERE id IN (SELECT group_id FROM removed) RETURNING id`, z, box)
	if err != nil {
		return err
	}
	defer rs.Close()
	changed := map[string]bool{}
	for rs.Next() {
		var gid string
		if err = rs.Scan(&gid); err != nil {
			return err
		}
		changed[gid] = true
	}
	if err = rs.Err(); err != nil {
		return err
	}
	if len(changed) == 0 {
		return nil
	}
	p, _, _, _, _, err := currentDraft(tx, z)
	if err != nil {
		return err
	}
	for _, s := range p.Slots {
		if changed[s.Group] {
			return invalidateGroupDraft(tx, z, author)
		}
	}
	return nil
}

// Drafts store group IDs. Snapshots freeze the corresponding members and
// names, so a later edit cannot change an approved or published schedule.
func resolveGroupTargets(q groupReader, z string, plans ...Plan) error {
	var groups map[string]screenGroup
	for _, p := range plans {
		for i := range p.Slots {
			s := &p.Slots[i]
			s.GroupBoxes, s.GroupName = nil, ""
			if s.Group == "" {
				continue
			}
			if groups == nil {
				all, err := readGroups(q, z)
				if err != nil {
					return err
				}
				groups = make(map[string]screenGroup, len(all))
				for _, g := range all {
					groups[g.ID] = g
				}
			}
			g := groups[s.Group]
			s.GroupBoxes, s.GroupName = g.Boxes, g.Name
		}
	}
	return nil
}

func hideGroupDetails(p Plan, u User) {
	for i := range p.Slots {
		s := &p.Slots[i]
		if !u.canUseGroup(s.GroupBoxes) {
			s.GroupBoxes, s.GroupName = nil, ""
		}
	}
}

func (s Slot) appliesTo(box string) bool {
	if s.Group != "" {
		return has(s.GroupBoxes, box)
	}
	return s.Box == "" || s.Box == box
}

// Group assignments have the same precedence as direct Box assignments.
// Group boxes are sorted by the database; intersect in linear time.
func shareTarget(a, b Slot) bool {
	if a.Group == "" && b.Group == "" {
		return a.Box == b.Box
	}
	if a.Group == "" {
		return a.Box != "" && b.appliesTo(a.Box)
	}
	if b.Group == "" {
		return b.Box != "" && a.appliesTo(b.Box)
	}
	for i, j := 0, 0; i < len(a.GroupBoxes) && j < len(b.GroupBoxes); {
		x, y := a.GroupBoxes[i], b.GroupBoxes[j]
		if x == y {
			return true
		}
		if x < y {
			i++
		} else {
			j++
		}
	}
	return false
}
