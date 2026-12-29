package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"fmt"
	"golang.org/x/crypto/bcrypt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

// Uses a disposable schema in a dedicated PostgreSQL test database.
func TestWorkflowPostgres(t *testing.T) {
	dsn := os.Getenv("LED_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set LED_TEST_DATABASE_URL for isolated PostgreSQL integration test")
	}
	ctl, e := sql.Open("postgres", dsn)
	if e != nil {
		t.Fatal(e)
	}
	defer ctl.Close()
	schema := "qa_" + id()
	if _, e = ctl.Exec("CREATE SCHEMA " + schema); e != nil {
		t.Fatal(e)
	}
	defer ctl.Exec("DROP SCHEMA " + schema + " CASCADE")
	uri, e := url.Parse(dsn)
	if e != nil {
		t.Fatal(e)
	}
	q := uri.Query()
	q.Set("search_path", schema)
	uri.RawQuery = q.Encode()
	db, e = sql.Open("postgres", uri.String())
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	data, _ := assets.ReadFile("schema.sql")
	if _, e = db.Exec(string(data)); e != nil {
		t.Fatal(e)
	}
	secret = id() + id()
	run := func(sqls string, args ...any) {
		t.Helper()
		if _, e := db.Exec(sqls, args...); e != nil {
			t.Fatal(e)
		}
	}
	run("INSERT INTO units(id,name) VALUES('A','A'),('B','B')")
	pw, _ := bcrypt.GenerateFromPassword([]byte("integration-password"), 4)
	for _, v := range []string{"alice", "bob"} {
		run("INSERT INTO users(id,login,password,role,unit) VALUES($1,$1,$2,'admin','A')", v, string(pw))
		run("INSERT INTO sessions VALUES($1,$1,now()+interval '1 day')", v)
	}
	token := func(u string) string { return sign(claims{u, u, "access", time.Now().Add(time.Hour).Unix()}) }
	mux := http.NewServeMux()
	registerPlans(mux)
	registerAdmin(mux)
	registerDevices(mux)
	registerMedia(mux)
	registerOps(mux)
	request := func(method, path, auth string, p any) (int, M) {
		r := httptest.NewRequest(method, path, bytes.NewBufferString(jsonstr(p)))
		r.Header.Set("Authorization", "Bearer "+auth)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		var v M
		json.Unmarshal(w.Body.Bytes(), &v)
		return w.Code, v
	}
	expect := func(code int, method, path, auth string, p any) M {
		t.Helper()
		s, v := request(method, path, auth, p)
		if s != code {
			t.Fatalf("%s %s got %d %v want %d", method, path, s, v, code)
		}
		return v
	}
	alice, bob := token("alice"), token("bob")
	expect(403, "GET", "/api/media?unit=B", alice, nil)
	pair := expect(200, "POST", "/api/pair/start", "", M{"Name": "Box 1", "Size": "1920×1080"})
	p := M{"Code": pair["Code"]}
	expect(200, "POST", "/api/pair/inspect?unit=A", alice, p)
	var wg sync.WaitGroup
	codes := make(chan int, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); s, _ := request("POST", "/api/pair/claim?unit=A", alice, p); codes <- s }()
	}
	wg.Wait()
	close(codes)
	wins := 0
	for n := range codes {
		if n == 200 {
			wins++
		}
	}
	if wins != 1 {
		t.Fatal("parallel claim", wins)
	}
	device := expect(200, "POST", "/api/pair/poll", "", pair)
	box, tok := device["id"].(string), device["token"].(string)
	expect(410, "POST", "/api/pair/poll", "", pair)
	late := expect(200, "POST", "/api/pair/start", "", M{"Name": "Box 1"})
	run("UPDATE pairs SET expires=now()-interval '1 second' WHERE code=$1", late["Code"])
	expect(400, "POST", "/api/pair/claim?unit=A", alice, M{"Code": late["Code"]})
	expect(200, "POST", "/api/box/beat", tok, M{"State": "ready", "Active": 0})
	a := defaults()
	a.Review = true
	expect(200, "PUT", "/api/config?unit=A", alice, a)
	for _, z := range []string{"A", "B"} {
		run("INSERT INTO media(id,unit,name,ext,state,settings,bytes,sha,kind) VALUES($1,$2,$1,'.png','ready','{}',42,$3,'image')", "file"+z, z, strings.Repeat("f", 64))
	}
	pl := Plan{Lists: []List{{ID: "list", Name: "Ảnh sảnh", Items: []Item{{Media: "fileB", Seconds: 4}}}}, Slots: []Slot{{ID: "slot", Name: "Cả tuần", List: "list", Start: "08:00", End: "17:00", Days: []int{1, 2, 3, 4, 5, 6, 7}}}, Fallback: "fileA"}
	action := func(want int, who, verb string, rev int64, p Plan) {
		t.Helper()
		expect(want, "POST", "/api/plans/"+verb+"?unit=A", who, M{"Rev": rev, "Body": p, "Reason": "Đổi giờ phát"})
	}
	action(400, alice, "save", 0, pl)
	pl.Lists[0].Items[0].Media = "fileA"
	action(200, alice, "save", 0, pl)
	action(409, alice, "save", 0, pl)
	action(400, alice, "publish", 1, pl)
	action(400, alice, "approve", 1, pl)
	action(200, bob, "reject", 1, pl)
	action(200, bob, "approve", 1, pl)
	action(200, alice, "publish", 1, pl)
	man := expect(200, "GET", "/api/box/manifest", tok, nil)
	if man["Version"].(float64) <= 0 {
		t.Fatal("empty version")
	}
	initial := jsonstr(man)
	c := pl.Slots[0]
	c.ID = "collision"
	pl.Slots = append(pl.Slots, c)
	action(400, alice, "save", 1, pl)
	pl.Slots = pl.Slots[:1]
	pl.Slots[0].Start = "10:00"
	action(200, alice, "save", 1, pl)
	action(400, alice, "publish", 2, pl)
	if got := expect(200, "GET", "/api/box/manifest", tok, nil); jsonstr(got) != initial {
		t.Fatal("draft mutated live snapshot")
	}
	// Archiving must not strand a draft with hidden media references.
	expect(409, "PUT", "/api/media/fileA?unit=A", alice, M{"Archive": true})
	var archived bool
	db.QueryRow("SELECT archived FROM media WHERE id='fileA'").Scan(&archived)
	if archived {
		t.Fatal("archived media still used by draft")
	}
	// Simulate a draft left by an older server after a media deletion. Creating
	// an unrelated playlist and repairing it in stages must still be possible.
	run("INSERT INTO media(id,unit,name,ext,state,settings,kind) VALUES('newFile','A','New','.png','ready','{}','image'),('pendingFile','A','Pending','.png','processing','{}','image')")
	run("UPDATE media SET archived=true WHERE id='fileA'")
	pl.Lists = append(pl.Lists, List{ID: "new-list", Name: "New", Items: []Item{{Media: "newFile", Seconds: 10}}})
	action(200, alice, "save", 2, pl)
	// Full release validation must still reject the old unavailable reference.
	action(400, bob, "approve", 3, pl)
	action(400, alice, "publish", 3, pl)
	for _, unavailable := range []string{"fileA", "fileB", "pendingFile", "missing"} {
		invalid := pl
		invalid.Lists = append(append([]List{}, pl.Lists...), List{ID: "invalid", Name: "Invalid", Items: []Item{{Media: unavailable, Seconds: 10}}})
		action(400, alice, "save", 3, invalid)
	}
	// First repair the fallback, then the playlist; neither step is blocked by
	// the other unchanged archived reference.
	pl.Fallback = "newFile"
	action(200, alice, "save", 3, pl)
	pl.Lists[0].Items[0].Media = "newFile"
	action(200, alice, "save", 4, pl)
	action(200, bob, "approve", 5, pl)
	action(200, alice, "publish", 5, pl)
	// Archive remains supported once the draft no longer references the file.
	run("UPDATE media SET archived=false WHERE id='fileA'")
	expect(200, "PUT", "/api/media/fileA?unit=A", alice, M{"Archive": true})
	run("UPDATE media SET archived=false WHERE id='fileA'")
	ev := []Event{{ID: "event1", Media: "fileA", Version: 1, Started: time.Now().UnixMilli(), Played: 4000, Outcome: "complete"}}
	for range 2 {
		expect(200, "POST", "/api/box/events", tok, ev)
	}
	var count int
	db.QueryRow("SELECT count(*) FROM events").Scan(&count)
	if count != 1 {
		t.Fatal("duplicate proof")
	}
	notice := expect(200, "POST", "/api/notices?unit=A", alice, M{"Box": box, "Media": "fileA", "Until": time.Now().Add(time.Minute).UnixMilli()})
	expect(200, "GET", "/api/box/notice", tok, nil)
	expect(200, "DELETE", "/api/notices/"+fmt.Sprint(notice["id"])+"?unit=A", alice, nil)
	run("INSERT INTO users(id,login,password,role,unit) VALUES('sup','sup',$1,'super','A')", string(pw))
	run("INSERT INTO sessions VALUES('sup','sup',now()+interval '1 day')")
	sup := token("sup")
	expect(404, "PUT", "/api/config?unit=X", sup, a)
	expect(404, "DELETE", "/api/units/X", sup, nil)
	db.QueryRow("SELECT count(*) FROM audit WHERE unit='X'").Scan(&count)
	if count != 0 {
		t.Fatal("audit for unknown unit")
	}
	account := M{"Login": "carol", "Password": "integration-password", "Role": "operator"}
	expect(404, "POST", "/api/users?unit=X", sup, account)
	expect(200, "POST", "/api/users?unit=A", sup, account)
	if got := expect(400, "POST", "/api/users?unit=A", sup, account); got["error"] != "Tên đăng nhập đã được dùng." {
		t.Fatal(got)
	}
	storage = t.TempDir()
	os.Mkdir(mediaPath("newFile", ""), 0700)
	os.WriteFile(playFile("newFile", "image"), []byte("0123456789"), 0600)
	run("UPDATE media SET sha='abc' WHERE id='newFile'")
	for _, v := range []struct {
		part, tag string
		code      int
		body      string
	}{
		{"", "", 200, "0123456789"},
		{"bytes=4-", "", 206, "456789"},
		{"bytes=4-", `"abc"`, 206, "456789"},
		{"bytes=4-", `"old"`, 200, "0123456789"},
		{"bytes=10-", "", 416, ""},
	} {
		r := httptest.NewRequest("GET", "/api/box/file/newFile", nil)
		r.Header.Set("Authorization", "Bearer "+tok)
		if v.part != "" {
			r.Header.Set("Range", v.part)
		}
		if v.tag != "" {
			r.Header.Set("If-Range", v.tag)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != v.code || (v.body != "" && w.Body.String() != v.body) {
			t.Fatalf("range %q %q got %d %q", v.part, v.tag, w.Code, w.Body.String())
		}
	}
	zone, _ := time.LoadLocation(a.Zone)
	a.From = time.Now().In(zone).Add(2 * time.Hour).Format("15:04")
	a.To = time.Now().In(zone).Add(3 * time.Hour).Format("15:04")
	expect(200, "PUT", "/api/config?unit=A", alice, a)
	expect(409, "GET", "/api/box/file/newFile", tok, nil)
	expect(200, "POST", "/api/devices/"+box+"/revoke?unit=A", alice, nil)
	expect(401, "POST", "/api/box/beat", tok, M{})
	run("UPDATE users SET disabled=true WHERE id='alice'")
	expect(401, "GET", "/api/devices?unit=A", alice, nil)
}
