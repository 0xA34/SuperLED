package main

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

// React Router routes use the entry page; missing assets and APIs stay 404.
func spaHandler(ui fs.FS) http.Handler {
	files := http.FileServer(http.FS(ui))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name == "api" || strings.HasPrefix(name, "api/") {
			http.NotFound(w, r)
			return
		}
		if name != "." && name != "" {
			if _, err := fs.Stat(ui, name); err != nil {
				if path.Ext(name) != "" || strings.HasPrefix(name, "assets/") {
					http.NotFound(w, r)
					return
				}
				clone := r.Clone(r.Context())
				clone.URL.Path = "/"
				files.ServeHTTP(w, clone)
				return
			}
		}
		files.ServeHTTP(w, r)
	})
}
