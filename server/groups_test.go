package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestGroupTargets(t *testing.T) {
	a := Slot{ID: "slot", Group: "north", GroupBoxes: []string{"a", "b"}, List: "morning", Start: "22:00", End: "02:00", Days: []int{1}, Priority: 2}
	b := Slot{Group: "west", GroupBoxes: []string{"b", "c"}, Start: "01:00", End: "03:00", Days: []int{2}, Priority: 2}
	if !meets(a, b) {
		t.Fatal("shared Box across midnight")
	}
	b.GroupBoxes = []string{"c"}
	if meets(a, b) {
		t.Fatal("disjoint groups")
	}
	b.Group, b.Box = "", "a"
	if !meets(a, b) {
		t.Fatal("same Box targeted directly")
	}
	b.Box = ""
	if meets(a, b) {
		t.Fatal("unit schedule should coexist")
	}
	m := Manifest{Plan: Plan{Slots: []Slot{a}, Lists: []List{{ID: "morning", Items: []Item{{Media: "photo"}}}}}, Files: map[string]File{"photo": {ID: "photo"}}}
	for _, box := range []string{"a", "b"} {
		slot := forBox(m, box).Plan.Slots[0]
		if slot.Box != box || slot.Group != "" || strings.Contains(jsonstr(slot), "Group") {
			t.Fatal("unexpected Box manifest", slot)
		}
	}
	if other := forBox(m, "c"); len(other.Files)+len(other.Plan.Slots)+len(other.Plan.Lists) != 0 {
		t.Fatal("non-member received content")
	}
}

func TestScreenGroupsPostgres(t *testing.T) {
	setupTestPostgres(t)
	schema, _ := assets.ReadFile("schema.sql")
	if _, e := db.Exec(string(schema)); e != nil {
		t.Fatal("restart", e)
	}
	_, e := db.Exec(`
  INSERT INTO units(id,name,config) VALUES ('A','A','{"Review":true}'),('B','B','{}');
  INSERT INTO users(id,login,password,role,unit,boxes) VALUES
    ('admin','admin','x','admin','A','[]'),('reviewer','reviewer','x','admin','A','[]'),
    ('limited','limited','x','operator','A','["a"]'),('full','full','x','operator','A','["a","b"]');
  INSERT INTO sessions SELECT id,id,now()+interval '1 hour' FROM users;
  INSERT INTO devices(id,name,unit,meta,token_hash,revoked) VALUES
    ('a','One','A','{}','1',false),('b','Two','A','{}','2',false),('c','Three','A','{}','3',false),
    ('off','Old','A','{}','4',true),('other','Four','B','{}','5',false);
  INSERT INTO media(id,unit,name,ext,state,settings) VALUES ('pic','A','Image','.png','ready','{}');`)
	if e != nil {
		t.Fatal(e)
	}
	mux := http.NewServeMux()
	registerDevices(mux)
	registerPlans(mux)
	request := func(want int, who, method, path string, p any) string {
		t.Helper()
		r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(jsonstr(p)))
		r.Header.Set("Authorization", "Bearer "+sign(claims{who, who, "access", time.Now().Add(time.Hour).Unix()}))
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s %s got %d %s want %d", who, method, path, w.Code, w.Body.String(), want)
		}
		return w.Body.String()
	}
	create := func(name string, boxes ...string) M { return M{"name": name, "boxes": boxes} }
	const groupURL = "screen-groups?unit=A"
	request(403, "admin", "GET", "screen-groups?unit=B", nil)
	request(403, "limited", "POST", groupURL, create("A", "a"))
	for _, v := range []string{"other", "off", "missing"} {
		request(400, "admin", "POST", groupURL, create("Test", "a", v))
	}
	request(400, "admin", "POST", groupURL, create("  ", "a"))
	var group screenGroup
	raw := request(200, "admin", "POST", groupURL, create(" Lobby ", "b", "a", "a"))
	if err := json.Unmarshal([]byte(raw), &group); err != nil || group.Name != "Lobby" || len(group.Boxes) != 2 || group.Rev != 1 {
		t.Fatal(raw)
	}
	request(409, "admin", "POST", groupURL, create("lobby", "a"))
	if strings.TrimSpace(request(200, "limited", "GET", groupURL, nil)) != "[]" {
		t.Fatal("partial visibility")
	}
	if !strings.Contains(request(200, "full", "GET", groupURL, nil), group.ID) {
		t.Fatal("operator missing fully assigned group")
	}
	path := "screen-groups/" + group.ID + "?unit=A"
	request(403, "full", "PUT", path, group)
	request(403, "limited", "DELETE", path+"&rev=1", nil)
	request(404, "admin", "PUT", "screen-groups/unknown?unit=A", group)
	slot := Slot{ID: "s", Group: group.ID, GroupBoxes: []string{"a"}, Name: "Morning", List: "l", Start: "08:00", End: "11:00", Days: []int{1}}
	plan := Plan{Lists: []List{{ID: "l", Name: "Ads", Items: []Item{{Media: "pic", Seconds: 4}}}}, Slots: []Slot{slot}}
	action := func(status int, who, verb string, rev int) {
		t.Helper()
		request(status, who, "POST", "plans/"+verb+"?unit=A", M{"Body": plan, "Rev": rev})
	}
	action(403, "limited", "save", 0)
	plan.Slots[0].Box = "a"
	action(400, "admin", "save", 0)
	plan.Slots[0].Box = ""
	action(409, "full", "save", 0)
	plan.Slots[0].GroupBoxes = nil
	action(200, "full", "save", 0)
	request(409, "admin", "DELETE", path+"&rev=1", nil)
	action(200, "reviewer", "approve", 1)
	action(200, "admin", "publish", 1)
	readManifest := func(box string) Manifest {
		t.Helper()
		var raw []byte
		var m Manifest
		if err := db.QueryRow("SELECT body FROM manifests WHERE box=$1 ORDER BY id DESC LIMIT 1", box).Scan(&raw); err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(raw, &m); err != nil {
			t.Fatal(err)
		}
		return m
	}
	if len(readManifest("a").Files) != 1 || len(readManifest("b").Files) != 1 || len(readManifest("c").Files) != 0 {
		t.Fatal("incorrect published group")
	}
	group.Boxes = []string{"b", "c"}
	group.Name = "New name"
	request(200, "admin", "PUT", path, group)
	request(409, "admin", "PUT", path, group)
	action(409, "admin", "publish", 1)
	action(400, "admin", "publish", 2)
	if len(readManifest("a").Files) != 1 || len(readManifest("c").Files) != 0 {
		t.Fatal("membership mutated live version")
	}
	draft := request(200, "admin", "GET", "plans?unit=A", nil)
	if !strings.Contains(draft, `"GroupBoxes":["b","c"]`) || !strings.Contains(draft, `"GroupBoxes":["a","b"]`) {
		t.Fatal(draft)
	}
	if strings.Contains(request(200, "limited", "GET", "plans?unit=A", nil), "GroupBoxes") {
		t.Fatal("operator saw other group members")
	}
	action(200, "reviewer", "approve", 2)
	action(200, "admin", "publish", 2)
	if len(readManifest("a").Files) != 0 || len(readManifest("c").Files) != 1 {
		t.Fatal("new targets not applied")
	}
	other := slot
	other.Group, other.ID, other.Box = "", "s2", "a"
	plan.Slots = append(plan.Slots, other)
	action(200, "admin", "save", 2)
	group.Rev = 2
	group.Boxes = []string{"a", "c"}
	request(409, "admin", "PUT", path, group)
	if !strings.Contains(request(200, "admin", "GET", groupURL, nil), `"boxes":["b","c"]`) {
		t.Fatal("conflict not rolled back")
	}
	request(200, "admin", "POST", "devices/c/revoke?unit=A", nil)
	if !strings.Contains(request(200, "admin", "GET", groupURL, nil), `"boxes":["b"]`) {
		t.Fatal("revoked member")
	}
	plan.Slots = nil
	action(200, "admin", "save", 4)
	request(409, "admin", "DELETE", path+"&rev=2", nil)
	request(200, "admin", "DELETE", path+"&rev=3", nil)
	request(404, "admin", "DELETE", path+"&rev=3", nil)
	var n int
	if err := db.QueryRow("SELECT count(*) FROM audit WHERE object=$1 AND action LIKE '%screen_group'", group.ID).Scan(&n); err != nil || n != 3 {
		t.Fatal("audit", n, err)
	}
}
