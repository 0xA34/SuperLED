package main

import (
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestFrontendSPARoutes(t *testing.T) {
	h := spaHandler(fstest.MapFS{
		"index.html":    {Data: []byte("<html>React frontend</html>")},
		"assets/app.js": {Data: []byte("console.log('app')")},
	})
	for _, tc := range []struct {
		path   string
		status int
	}{
		{"/", 200}, {"/devices", 200}, {"/devices/box-1", 200},
		{"/assets/app.js", 200}, {"/assets/missing.js", 404},
		{"/api/missing", 404}, {"/api/v1/simulator/box", 404},
	} {
		t.Run(tc.path, func(t *testing.T) {
			w := httptest.NewRecorder()
			h.ServeHTTP(w, httptest.NewRequest("GET", tc.path, nil))
			if w.Code != tc.status {
				t.Fatalf("got %d, want %d", w.Code, tc.status)
			}
		})
	}
}
