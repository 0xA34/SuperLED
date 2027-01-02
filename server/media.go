package main

import (
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

var suffix = map[string]string{".png": "png_pipe", ".jpg": "jpeg_pipe", ".jpeg": "jpeg_pipe", ".gif": "gif", ".mp4": "mov", ".mov": "mov", ".avi": "avi"}

func mediaPath(mid, file string) string { return filepath.Join(storage, mid, file) }
func upload(w http.ResponseWriter, r *http.Request, u User, z string) error {
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	ext := strings.ToLower(filepath.Ext(name))
	if suffix[ext] == "" || len(name) > 250 {
		return bad("Chọn MP4, MOV, AVI, GIF, PNG hoặc JPEG.")
	}
	c, e := cfg(z)
	if e != nil {
		return e
	}
	mid := id()
	d := mediaPath(mid, "")
	if e = os.MkdirAll(d, 0700); e != nil {
		return e
	}
	ok := false
	defer func() {
		if !ok {
			os.RemoveAll(d)
		}
	}()
	f, e := os.Create(mediaPath(mid, "source"+ext))
	if e != nil {
		return e
	}
	r.Body = http.MaxBytesReader(w, r.Body, int64(num(env("MAX_UPLOAD_MB", "512"), 512))<<20)
	n, e := io.Copy(f, r.Body)
	ce := f.Close()
	if e != nil || n == 0 {
		return bad("Tệp rỗng, tải bị ngắt hoặc vượt dung lượng cho phép.")
	}
	if ce != nil {
		return ce
	}
	_, e = db.Exec("INSERT INTO media(id,unit,name,ext,state,settings) VALUES($1,$2,$3,$4,'queued',$5)", mid, z, name, ext, jsonstr(c))
	if e != nil {
		return e
	}
	ok = true
	audit(u.Login, z, "upload", mid)
	return send(w, M{"id": mid})
}
func mediaWorkers() {
	_, _ = db.Exec("UPDATE media SET state='queued' WHERE state='processing'")
	n := num(env("FFMPEG_WORKERS", "2"), 2)
	for i := 0; i < max(1, min(n, 8)); i++ {
		go func() {
			for {
				var mid, ext, unit string
				e := db.QueryRow("UPDATE media SET state='processing' WHERE id=(SELECT id FROM media WHERE state='queued' AND NOT archived ORDER BY created FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id,ext,unit").Scan(&mid, &ext, &unit)
				if e != nil {
					time.Sleep(time.Second)
					continue
				}
				if err := convert(mid, ext, unit); err != nil {
					msg := err.Error()
					if len(msg) > 400 {
						msg = msg[len(msg)-400:]
					}
					_, _ = db.Exec("UPDATE media SET state='error',error=$2 WHERE id=$1", mid, msg)
				}
			}
		}()
	}
}
func convert(mid, ext, unit string) error {
	c := defaults()
	var raw string
	e := db.QueryRow("SELECT settings FROM media WHERE id=$1", mid).Scan(&raw)
	if e != nil {
		return e
	}
	if e = unmarshal([]byte(raw), &c); e != nil {
		return e
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Minute)
	defer cancel()
	input := mediaPath(mid, "source"+ext)
	filter := fmt.Sprintf("scale=%d:%d", c.W, c.H)
	if c.Fit == "contain" {
		filter += fmt.Sprintf(":force_original_aspect_ratio=decrease,pad=%d:%d:(ow-iw)/2:(oh-ih)/2", c.W, c.H)
	} else if c.Fit == "cover" {
		filter += fmt.Sprintf(":force_original_aspect_ratio=increase,crop=%d:%d", c.W, c.H)
	}
	filter += fmt.Sprintf(",pad=%d:%d:%d:%d,setsar=1", c.Width, c.Height, c.X, c.Y)
	args := []string{"-nostdin", "-y", "-loglevel", "error", "-protocol_whitelist", "file,pipe", "-f", suffix[ext], "-i", input, "-map", "0:v:0", "-filter_threads", "1", "-vf", filter, "-threads", "2"}
	kind := "video"
	out := mediaPath(mid, "play.mp4")
	if ext == ".jpg" || ext == ".jpeg" || ext == ".png" {
		kind = "image"
		out = mediaPath(mid, "play.png")
		args = append(args, "-frames:v", "1", "-c:v", "png")
	} else {
		args = append(args, "-map", "0:a:0?", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-b:v", fmt.Sprintf("%dk", c.Bitrate), "-c:a", "aac", "-movflags", "+faststart")
	}
	args = append(args, out)
	if b, e := exec.CommandContext(ctx, "ffmpeg", args...).CombinedOutput(); e != nil {
		return fmt.Errorf("FFmpeg: %s", b)
	}
	if b, e := exec.CommandContext(ctx, "ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", out, "-frames:v", "1", "-vf", "scale=320:-2", "-threads", "1", mediaPath(mid, "thumb.jpg")).CombinedOutput(); e != nil {
		return fmt.Errorf("Thumbnail: %s", b)
	}
	var seconds float64
	if kind == "video" {
		b, e := exec.CommandContext(ctx, "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", out).Output()
		if e != nil {
			return e
		}
		seconds, e = strconv.ParseFloat(strings.TrimSpace(string(b)), 64)
		if e != nil || seconds <= 0 {
			return fmt.Errorf("Không đọc được thời lượng")
		}
	}
	f, e := os.Open(out)
	if e != nil {
		return e
	}
	defer f.Close()
	h := sha256.New()
	n, e := io.Copy(h, f)
	if e != nil {
		return e
	}
	_, e = db.Exec("UPDATE media SET state='ready',kind=$2,bytes=$3,sha=$4,seconds=$5 WHERE id=$1", mid, kind, n, fmt.Sprintf("%x", h.Sum(nil)), seconds)
	return e
}
func playFile(mid, kind string) string {
	if kind == "image" {
		return mediaPath(mid, "play.png")
	}
	return mediaPath(mid, "play.mp4")
}
func registerMedia(m *http.ServeMux) {
	m.HandleFunc("POST /api/media", wrap(admin(upload)))
	m.HandleFunc("GET /api/media", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		return replyRows(w, "SELECT id,name,state,error,bytes,kind,seconds,tag,valid_from,valid_until,created FROM media WHERE unit=$1 AND NOT archived ORDER BY created DESC", z)
	})))
	m.HandleFunc("GET /api/media/{id}/{part}", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		mid := r.PathValue("id")
		f, e := fileMeta(z, mid)
		if e != nil {
			return missing()
		}
		path := playFile(mid, f.Kind)
		if r.PathValue("part") == "thumb" {
			path = mediaPath(mid, "thumb.jpg")
		}
		http.ServeFile(w, r, path)
		return nil
	})))
	m.HandleFunc("PUT /api/media/{id}", wrap(admin(func(w http.ResponseWriter, r *http.Request, u User, z string) error {
		var p struct {
			Tag         string
			From, Until int64
			Archive     bool
		}
		if e := decode(r, &p); e != nil {
			return e
		}
		if p.From < 0 || p.Until < 0 || p.Until > 0 && p.Until <= p.From {
			return bad("Thời điểm hết hạn phải sau thời điểm bắt đầu.")
		}
		mid := r.PathValue("id")
		tx, e := db.Begin()
		if e != nil {
			return e
		}
		defer tx.Rollback()
		if e = lock(tx, z); e != nil {
			return e
		}
		if p.Archive {
			draft, _, _, _, _, err := currentDraft(tx, z)
			if err != nil {
				return err
			}
			if planUsesMedia(draft, mid) {
				return problem{409, "Tệp còn được bản nháp sử dụng. Hãy gỡ hoặc thay tệp trong playlist và nội dung mặc định, lưu bản nháp rồi xóa lại."}
			}
		}
		res, e := tx.Exec("UPDATE media SET tag=$3,valid_from=$4,valid_until=$5,archived=$6 WHERE id=$1 AND unit=$2", mid, z, p.Tag, p.From, p.Until, p.Archive)
		if e != nil {
			return e
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return missing()
		}
		_, e = tx.Exec("UPDATE drafts SET approved='',rev=rev+1,author=$2 WHERE unit=$1", z, u.ID)
		if e != nil {
			return e
		}
		if e = tx.Commit(); e != nil {
			return e
		}
		audit(u.Login, z, "edit_media", mid)
		return statusOK(w)
	})))
}

var transferMu sync.Mutex
var downloads = map[string]int{}
var errDownloadClosed = problem{http.StatusConflict, "Ngoài khung giờ tải."}

func streamMedia(w http.ResponseWriter, r *http.Request, box, z string) error {
	mid := r.PathValue("id")
	var kind, sha string
	e := db.QueryRow("SELECT m.kind,m.sha FROM media m WHERE m.id=$1 AND m.unit=$2 AND m.state='ready' AND (EXISTS(SELECT 1 FROM (SELECT body FROM manifests WHERE box=$3 ORDER BY id DESC LIMIT 1) j WHERE j.body->'Files' ? m.id) OR EXISTS(SELECT 1 FROM notices WHERE box=$3 AND media=m.id AND NOT cancelled AND until_ms>$4))", mid, z, box, time.Now().UnixMilli()).Scan(&kind, &sha)
	if e != nil {
		return missing()
	}
	c, e := cfg(z)
	if e != nil {
		return e
	}
	loc, e := time.LoadLocation(c.Zone)
	if e != nil {
		return e
	}
	if !windowOpen(c, time.Now().In(loc)) {
		return errDownloadClosed
	}
	f, e := os.Open(playFile(mid, kind))
	if e != nil {
		return e
	}
	defer f.Close()
	transferMu.Lock()
	downloads[z]++
	transferMu.Unlock()
	defer func() { transferMu.Lock(); downloads[z]--; transferMu.Unlock() }()
	if kind == "video" {
		w.Header().Set("Content-Type", "video/mp4")
	} else {
		w.Header().Set("Content-Type", "image/png")
	}
	w.Header().Set("ETag", `"`+sha+`"`)
	out := &throttled{ResponseWriter: w, r: r, c: c, loc: loc, unit: z}
	return out.serve(f)
}

type throttled struct {
	http.ResponseWriter
	r       *http.Request
	c       Config
	loc     *time.Location
	unit    string
	pending int
	closed  bool
}

func (t *throttled) serve(f io.ReadSeeker) error {
	http.ServeContent(t, t.r, "", time.Time{}, f)
	if t.pending == 0 {
		// Never append a JSON error to a transfer that has already started.
		return nil
	}
	for _, key := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag"} {
		t.Header().Del(key)
	}
	if t.closed {
		return errDownloadClosed
	}
	return io.ErrUnexpectedEOF
}

// ServeContent announces the length before reading the file. Wait for the
// first chunk so the window can still close without committing a 200 or 206.
func (t *throttled) WriteHeader(code int) {
	if (code == http.StatusOK || code == http.StatusPartialContent) &&
		t.r.Method != http.MethodHead && t.Header().Get("Content-Length") != "0" {
		t.pending = code
		return
	}
	t.ResponseWriter.WriteHeader(code)
}

func (t *throttled) Write(b []byte) (int, error) {
	start := time.Now()
	if !windowOpen(t.c, start.In(t.loc)) {
		t.closed = true
		return 0, errDownloadClosed
	}
	if t.pending != 0 {
		t.ResponseWriter.WriteHeader(t.pending)
		t.pending = 0
	}
	n, e := t.ResponseWriter.Write(b)
	if e != nil {
		return n, e
	}
	rate := t.c.BoxKbps
	if t.c.SiteKbps > 0 {
		transferMu.Lock()
		share := max(1, t.c.SiteKbps/max(1, downloads[t.unit]))
		transferMu.Unlock()
		if rate == 0 || share < rate {
			rate = share
		}
	}
	if rate > 0 {
		delay := time.Duration(float64(n)*8/float64(rate*1000)*float64(time.Second)) - time.Since(start)
		if delay > 0 {
			select {
			case <-t.r.Context().Done():
				return n, t.r.Context().Err()
			case <-time.After(delay):
			}
		}
	}
	return n, nil
}
func windowOpen(c Config, t time.Time) bool {
	if c.From == "" {
		return true
	}
	n := 60*t.Hour() + t.Minute()
	a, b := minute(c.From), minute(c.To)
	if a < b {
		return n >= a && n < b
	}
	return n >= a || n < b
}
