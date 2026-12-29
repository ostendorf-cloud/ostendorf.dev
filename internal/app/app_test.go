// SPDX-License-Identifier: Apache-2.0

package app_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/app"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/config"
)

func listen(t *testing.T) net.Listener {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	return ln
}

func get(t *testing.T, url string) int {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode
}

func TestServeStartsAndStopsCleanlyWithoutContactSettings(t *testing.T) {
	t.Parallel()
	cfg, err := config.Load(func(name string) string {
		if name == config.Prefix+"SITE_URL" {
			return "https://ostendorf.example"
		}
		return ""
	})
	if err != nil {
		t.Fatal(err)
	}
	a, err := app.New(cfg, slog.New(slog.DiscardHandler))
	if err != nil {
		t.Fatal(err)
	}
	ln, metricsLn := listen(t), listen(t)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- a.Serve(ctx, ln, metricsLn) }()

	if got := get(t, "http://"+ln.Addr().String()+"/healthz"); got != http.StatusOK {
		t.Fatalf("healthz = %d", got)
	}
	if got := get(t, "http://"+ln.Addr().String()+"/readyz"); got != http.StatusOK {
		t.Fatalf("readyz = %d", got)
	}
	if got := get(t, "http://"+metricsLn.Addr().String()+"/metrics"); got != http.StatusOK {
		t.Fatalf("metrics = %d", got)
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("Serve = %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the server did not stop")
	}
}

func fakeCVDHandler(t *testing.T, wantToken string, fail *atomic.Bool, failed chan<- struct{}) http.Handler {
	t.Helper()
	makeCV := func(lang string) string {
		cat := "Tools"
		if lang == "de" {
			cat = "Werkzeuge"
		}
		return `{
			"schema_version": 1,
			"language": "` + lang + `",
			"unknown_extra": "must-not-leak",
			"contact": {"email": "secret@example.test", "address": {"street": "Secret 1", "city": "Aachen"}, "profiles": []},
			"references": [{"id": "r1", "name": "Secret Ref", "role": "Boss"}],
			"experience": [{"id": "e1", "employer": "Stackmeister", "title": "Engineer", "start": "2026-03", "end": null, "summary": null, "location": null, "employment_type": null}],
			"education": [{"id": "ed1", "institution": "Uni", "degree": "M.Sc.", "start": "2024-03", "end": "2026-02", "summary": null, "grade": "1,6"}],
			"engagements": [{"id": "en1", "experience": "e1", "title": "Title", "industry": "Public", "start": "2026", "end": null, "summary": "Long"}],
			"skills": [{"id": "go", "name": "Go", "level": "expert", "evidence": [], "category": "prog"}],
			"projects": [{
				"id": "cv",
				"github_repo": "ostendorf-cloud/cv",
				"name": "cv",
				"description": "Desc",
				"summary": "Summary ` + lang + `",
				"audience": "Developers",
				"category": "` + cat + `",
				"category_id": "tools",
				"technologies": ["Go"],
				"license": "Apache-2.0",
				"license_kind": "open_source",
				"state": "active",
				"emoji": null,
				"links": [{"type": "repository", "url": "https://github.com/ostendorf-cloud/cv"}],
				"latest_release": {"tag": "v0.2.0", "name": "v0.2.0", "url": null, "published_at": "2026-12-28T23:00:00Z"}
			}],
			"certificates": [], "languages": [], "volunteering": [], "awards": [],
			"exam_results": [], "courses": [], "publications": [], "patents": [],
			"skill_categories": [], "tools": []
		}`
	}
	makeProjects := func(lang string) string {
		cat := "Tools"
		if lang == "de" {
			cat = "Werkzeuge"
		}
		return `{
			"refreshed_at": "2026-12-28T23:30:00Z",
			"items": [{
				"id": "cv",
				"github_repo": "ostendorf-cloud/cv",
				"name": "cv",
				"description": "Desc",
				"summary": "Summary ` + lang + `",
				"audience": "Developers",
				"category": "` + cat + `",
				"category_id": "tools",
				"technologies": ["Go"],
				"license": "Apache-2.0",
				"license_kind": "open_source",
				"state": "active",
				"emoji": null,
				"links": [{"type": "repository", "url": "https://github.com/ostendorf-cloud/cv"}],
				"latest_release": {"tag": "v0.2.0", "name": "v0.2.0", "url": null, "published_at": "2026-12-28T23:00:00Z"}
			}]
		}`
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+wantToken {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if fail.Load() {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte("secret-upstream-error-body"))
			select {
			case failed <- struct{}{}:
			default:
			}
			return
		}
		lang := r.URL.Query().Get("lang")
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/v1/cv":
			_, _ = w.Write([]byte(makeCV(lang)))
		case "/v1/projects":
			_, _ = w.Write([]byte(makeProjects(lang)))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	})
}

func getBody(t *testing.T, url string) (int, http.Header, string) {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, resp.Header, string(b)
}

func TestCVDIsReadWithTheTokenAfterAFailedStart(t *testing.T) {
	t.Parallel()
	const token = "super-secret-cvd-reader-token"
	var fail atomic.Bool
	failed := make(chan struct{}, 1)
	fail.Store(true)

	upstream := httptest.NewServer(fakeCVDHandler(t, token, &fail, failed))
	defer upstream.Close()

	tokenPath := filepath.Join(t.TempDir(), "token")
	if err := os.WriteFile(tokenPath, []byte(token+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Load(func(name string) string {
		switch name {
		case config.Prefix + "SITE_URL":
			return "https://ostendorf.example"
		case config.Prefix + "CVD_URL":
			return upstream.URL
		case config.Prefix + "CVD_TOKEN_FILE":
			return tokenPath
		default:
			return ""
		}
	})
	if err != nil {
		t.Fatal(err)
	}

	var logBuf syncBuffer
	logger := slog.New(slog.NewJSONHandler(&logBuf, &slog.HandlerOptions{Level: slog.LevelInfo}))
	a, err := app.New(cfg, logger)
	if err != nil {
		t.Fatal(err)
	}

	ln, metricsLn := listen(t), listen(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- a.Serve(ctx, ln, metricsLn) }()
	base := "http://" + ln.Addr().String()

	// Ready even while cvd is failing; data endpoints answer 503 data_unavailable.
	if code, _, _ := getBody(t, base+"/readyz"); code != http.StatusOK {
		t.Fatalf("readyz = %d", code)
	}
	if code, _, body := getBody(t, base+"/v1/projects?lang=en"); code != http.StatusServiceUnavailable || !strings.Contains(body, `"data_unavailable"`) {
		t.Fatalf("before first refresh: %d %s", code, body)
	}

	// A cold cache can answer 503 before the first authenticated refresh starts.
	select {
	case <-failed:
	case <-time.After(5 * time.Second):
		t.Fatal("no authenticated refresh failed")
	}

	fail.Store(false)
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		code, _, _ := getBody(t, base+"/v1/projects?lang=en")
		if code == http.StatusOK {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}

	for _, tc := range []struct {
		path string
		want string
	}{
		{"/v1/projects?lang=en", `"Summary en"`},
		{"/v1/projects?lang=de", `"Summary de"`},
		{"/v1/cv?lang=en", `"Stackmeister"`},
		{"/v1/cv?lang=de", `"Stackmeister"`},
	} {
		code, hdr, body := getBody(t, base+tc.path)
		if code != http.StatusOK || !strings.Contains(body, tc.want) || hdr.Get("ETag") == "" {
			t.Fatalf("%s: %d %s", tc.path, code, body)
		}
		for _, leaked := range []string{"secret@example.test", "Secret 1", "Secret Ref", "must-not-leak", token} {
			if strings.Contains(body, leaked) {
				t.Fatalf("%s leaked %q: %s", tc.path, leaked, body)
			}
		}
	}

	// Verify metrics expose cvd counters and last success timestamp.
	if _, _, m := getBody(t, "http://"+metricsLn.Addr().String()+"/metrics"); !strings.Contains(m, `ostendorf_dev_api_cvd_refreshes_total{result="ok"} 1`) ||
		!strings.Contains(m, `ostendorf_dev_api_cvd_refreshes_total{result="error"}`) ||
		!strings.Contains(m, `ostendorf_dev_api_cvd_last_success_timestamp_seconds `) {
		t.Fatalf("unexpected metrics:\n%s", m)
	}

	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("Serve = %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("server did not stop")
	}

	logs := logBuf.String()
	// Contact form off with no contact settings must be logged at INFO level.
	foundInfoContactOff := false
	for _, line := range strings.Split(strings.TrimSpace(logs), "\n") {
		var rec map[string]any
		if err := json.Unmarshal([]byte(line), &rec); err != nil {
			t.Fatalf("non-JSON log line: %q", line)
		}
		if rec["msg"] == "contact form is off: both routes answer not_configured" && rec["level"] == "INFO" {
			foundInfoContactOff = true
		}
	}
	if !foundInfoContactOff {
		t.Fatalf("expected INFO log for contact form off, got:\n%s", logs)
	}
	for _, secret := range []string{token, "secret-upstream-error-body"} {
		if strings.Contains(logs, secret) {
			t.Fatalf("logs leaked %q:\n%s", secret, logs)
		}
	}
}

// syncBuffer is a log target that a test reads while the server writes.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.buf.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.buf.String()
}
