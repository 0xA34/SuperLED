package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestDownloadWindow(t *testing.T) {
	c := Config{From: "22:00", To: "02:00"}
	for _, tc := range []struct {
		at   string
		open bool
	}{
		{"21:59", false},
		{"22:00", true},
		{"00:00", true},
		{"01:59", true},
		{"02:00", false},
	} {
		at, err := time.Parse("15:04", tc.at)
		if err != nil {
			t.Fatal(err)
		}
		if windowOpen(c, at) != tc.open || !windowOpen(Config{}, at) {
			t.Errorf("unexpected download window at %s", tc.at)
		}
	}
}

func TestDownloadClosesBeforeFirstByte(t *testing.T) {
	// The request passed the initial check, but it is now outside the window.
	now := time.Now().UTC()
	c := Config{From: now.Add(time.Hour).Format("15:04"), To: now.Add(2 * time.Hour).Format("15:04")}
	h := wrap(func(w http.ResponseWriter, r *http.Request) error {
		w.Header().Set("ETag", `"tag"`)
		w.Header().Set("Content-Type", "image/png")
		out := &throttled{ResponseWriter: w, r: r, c: c, loc: time.UTC}
		return out.serve(strings.NewReader("0123456789"))
	})
	for _, part := range []string{"", "bytes=4-"} {
		r := httptest.NewRequest(http.MethodGet, "/file", nil)
		r.Header.Set("Range", part)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		res := w.Result()
		var msg M
		if res.StatusCode != http.StatusConflict || res.Header.Get("Content-Type") != "application/json" ||
			json.Unmarshal(w.Body.Bytes(), &msg) != nil || msg["error"] != "Ngoài khung giờ tải." {
			t.Fatalf("range %q: got %d %v %q", part, res.StatusCode, res.Header, w.Body.String())
		}
		for _, key := range []string{"Content-Length", "Content-Range", "ETag", "Accept-Ranges"} {
			if res.Header.Get(key) != "" {
				t.Errorf("unexpected %s in error response: %v", key, res.Header)
			}
		}
	}
}
