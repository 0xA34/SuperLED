package main

import (
	"testing"
	"time"
)

func TestMidnight(t *testing.T) {
	z, _ := time.LoadLocation("Asia/Ho_Chi_Minh")
	s := Slot{Box: "", Start: "22:00", End: "02:00", Days: []int{1}, First: "2026-12-07", Last: "2026-12-07"}
	a := time.Date(2026, 12, 8, 1, 59, 0, 0, z)
	if !active(s, a) || active(s, a.Add(time.Minute)) {
		t.Fatal("overnight boundary")
	}
	b := Slot{Start: "01:00", End: "03:00", Days: []int{2}, First: "2026-12-08", Last: "2026-12-08"}
	if !meets(s, b) || !meets(b, s) {
		t.Fatal("cross-day conflict")
	}
	b.Start = "02:00"
	if meets(s, b) {
		t.Fatal("exclusive end")
	}
}
func TestPriorityAndScope(t *testing.T) {
	p := Plan{Slots: []Slot{{ID: "all", Start: "08:00", End: "17:00", Days: []int{1}}, {ID: "local", Box: "A", Start: "09:00", End: "09:15", Days: []int{1}}}}
	tm := time.Date(2026, 12, 7, 9, 0, 0, 0, time.UTC)
	if winner(p, "A", tm).ID != "local" || winner(p, "B", tm).ID != "all" || winner(p, "A", tm.Add(15*time.Minute)).ID != "all" {
		t.Fatal("priority")
	}
	p.Slots[0].Priority = 1
	if winner(p, "A", tm).ID != "all" {
		t.Fatal("numeric priority")
	}
}
func TestTokenAndConfig(t *testing.T) {
	old := secret
	secret = id() + id()
	defer func() { secret = old }()
	cs := claims{"uid", "sid", "access", time.Now().Add(time.Minute).Unix()}
	tok := sign(cs)
	got, ok := parse(tok, "access")
	if !ok || got != cs {
		t.Fatal("valid token")
	}
	if _, ok = parse(tok+"a", "access"); ok {
		t.Fatal("modified token")
	}
	if _, ok = parse(tok, "refresh"); ok {
		t.Fatal("wrong token kind")
	}
	if !defaults().valid() {
		t.Fatal("default config is invalid")
	}
}
