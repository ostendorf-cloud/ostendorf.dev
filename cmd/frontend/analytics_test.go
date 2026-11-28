package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/frontend"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/routes"
)

const testWebsiteID = "0f1e2d3c-4b5a-4968-8776-655443322110"

// fakeUmami records every body posted to it and opens no socket.
type fakeUmami struct {
	mu    sync.Mutex
	posts []string
	// block, when not nil, holds every post until it is closed.
	block <-chan struct{}
}

func (f *fakeUmami) RoundTrip(req *http.Request) (*http.Response, error) {
	body, _ := io.ReadAll(req.Body)
	f.mu.Lock()
	f.posts = append(f.posts, string(body))
	f.mu.Unlock()
	if f.block != nil {
		select {
		case <-f.block:
		case <-req.Context().Done():
			return nil, req.Context().Err()
		}
	}
	return &http.Response{
		StatusCode: http.StatusOK, Header: http.Header{},
		Body: io.NopCloser(strings.NewReader("")), Request: req,
	}, nil
}

type sentPayload struct {
	Website  string `json:"website"`
	Hostname string `json:"hostname"`
	URL      string `json:"url"`
	Referrer string `json:"referrer"`
	IP       string `json:"ip"`
}

func (f *fakeUmami) payloads(t *testing.T) []sentPayload {
	t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []sentPayload
	for _, raw := range f.posts {
		var ev struct {
			Payload sentPayload `json:"payload"`
		}
		if err := json.Unmarshal([]byte(raw), &ev); err != nil {
			t.Fatalf("decode view %q: %v", raw, err)
		}
		out = append(out, ev.Payload)
	}
	return out
}

func (f *fakeUmami) count() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.posts)
}

func (f *fakeUmami) urls(t *testing.T) []string {
	t.Helper()
	var out []string
	for _, p := range f.payloads(t) {
		out = append(out, p.URL)
	}
	slices.Sort(out)
	return out
}

// countingServer is a server with page view counting on and posting to f.
func countingServer(t *testing.T, f *fakeUmami, env map[string]string) *frontend.Server {
	t.Helper()
	merged := map[string]string{
		"UMAMI_URL":        "https://umami.example.test",
		"UMAMI_WEBSITE_ID": testWebsiteID,
	}
	for k, v := range env {
		merged[k] = v
	}
	return server(t, merged, options{umamiHTTP: &http.Client{Transport: f}})
}

func closeServer(t *testing.T, s *frontend.Server) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if err := s.Close(ctx); err != nil {
		t.Fatalf("Close() error = %v", err)
	}
}

// pagePaths is the canonical path of every route in every language, as
// govue's frontend serves it: the home page with a trailing slash, every
// other page without.
func pagePaths(t *testing.T) []string {
	t.Helper()
	table, err := routes.Load()
	if err != nil {
		t.Fatalf("routes.Load() error = %v", err)
	}
	var out []string
	for _, code := range languages {
		for _, r := range table {
			out = append(out, "/"+code+"/"+r.Slug)
		}
	}
	return out
}

// TestEveryPageIsCountedUnderItsRoutePattern proves each route of each
// language is reported by its pattern path, through the real handler, with
// the site's own host name and the masked client address.
func TestEveryPageIsCountedUnderItsRoutePattern(t *testing.T) {
	t.Parallel()
	fake := &fakeUmami{}
	s := countingServer(t, fake, nil)
	h := s.Handler()

	want := pagePaths(t)
	for _, path := range want {
		if rec := visit(t, h, path, nil); rec.Code != http.StatusOK {
			t.Fatalf("GET %s status = %d, want 200", path, rec.Code)
		}
	}
	closeServer(t, s)

	for _, p := range fake.payloads(t) {
		if p.Website != testWebsiteID {
			t.Errorf("website = %q, want %q", p.Website, testWebsiteID)
		}
		if p.Hostname != "ostendorf.dev" {
			t.Errorf("hostname = %q, want the SITE_URL host", p.Hostname)
		}
		if p.IP != "203.0.113.0" {
			t.Errorf("ip = %q, want the /24 mask 203.0.113.0", p.IP)
		}
	}
	slices.Sort(want)
	if got := fake.urls(t); !slices.Equal(got, want) {
		t.Errorf("counted %q, want %q", got, want)
	}
}

// TestAnalyticsCountsOnlyPages proves a page answered with 200 or revalidated
// with 304 is counted by its pattern and without the query, and a redirect,
// an alias, a 404, an asset, a public file, robots.txt, the sitemap, a HEAD
// request, Do Not Track and a bot count nothing.
func TestAnalyticsCountsOnlyPages(t *testing.T) {
	t.Parallel()
	fake := &fakeUmami{}
	s := countingServer(t, fake, nil)
	h := s.Handler()

	page := visit(t, h, "/de/imprint?utm_source=x", nil)
	visit(t, h, "/en/", nil)
	visit(t, h, "/de/imprint", http.Header{"If-None-Match": {page.Header().Get("ETag")}})

	for _, path := range []string{
		"/", "/de", "/de/privacy/", "/imprint", "/impressum", "/datenschutz", "/datenschutzerklaerung",
		"/de/imprint/", "/nope", "/de/nope", "/assets/nope.js", "/robots.txt", "/sitemap.xml",
		"/favicon.svg", "/api/v1/anything", "/terms", "/agb",
	} {
		visit(t, h, path, http.Header{"Accept-Language": {"de"}})
	}
	// Do Not Track, Global Privacy Control, a prefetch and a bot.
	for _, header := range []http.Header{
		{"Dnt": {"1"}},
		{"Sec-Gpc": {"1"}},
		{"Sec-Purpose": {"prefetch"}},
		{"User-Agent": {"Googlebot/2.1"}},
	} {
		visit(t, h, "/de/privacy", header)
	}
	head := httptest.NewRequestWithContext(t.Context(), http.MethodHead, "/de/privacy", nil)
	head.RemoteAddr = visitorAddr
	head.Header.Set("User-Agent", visitorUA)
	h.ServeHTTP(httptest.NewRecorder(), head)

	closeServer(t, s)
	want := []string{"/de/imprint", "/de/imprint", "/en/"}
	if got := fake.urls(t); !slices.Equal(got, want) {
		t.Errorf("counted %q, want %q", got, want)
	}
}

// TestQueryStringNeverLeaves proves a token in the query and a referrer path
// never reach Umami.
func TestQueryStringNeverLeaves(t *testing.T) {
	t.Parallel()
	fake := &fakeUmami{}
	s := countingServer(t, fake, nil)

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/de/imprint?token=s3cr3t-token&id=4711", nil)
	req.RemoteAddr = visitorAddr
	req.Header.Set("User-Agent", visitorUA)
	req.Header.Set("Referer", "https://other.example.test/reset/s3cr3t-path?k=s3cr3t-ref")
	rec := httptest.NewRecorder()
	s.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	closeServer(t, s)

	if fake.count() != 1 {
		t.Fatalf("reported %d views, want 1", fake.count())
	}
	for _, raw := range fake.posts {
		for _, secret := range []string{"s3cr3t", "4711", "token", "?"} {
			if strings.Contains(raw, secret) {
				t.Errorf("payload %s contains %q", raw, secret)
			}
		}
	}
	p := fake.payloads(t)[0]
	if p.URL != "/de/imprint" {
		t.Errorf("url = %q, want the pattern path /de/imprint", p.URL)
	}
	if p.Referrer != "https://other.example.test/" {
		t.Errorf("referrer = %q, want the origin only", p.Referrer)
	}
}

// TestSlowUmamiNeverDelaysAResponse proves a client that holds every post
// does not hold a page.
func TestSlowUmamiNeverDelaysAResponse(t *testing.T) {
	t.Parallel()
	release := make(chan struct{})
	fake := &fakeUmami{block: release}
	s := countingServer(t, fake, nil)

	done := make(chan int, 1)
	go func() { done <- visit(t, s.Handler(), "/de/", nil).Code }()
	select {
	case code := <-done:
		if code != http.StatusOK {
			t.Fatalf("status = %d, want 200", code)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the response waited for Umami")
	}
	close(release)
	closeServer(t, s)
}

// TestRateLimitedRequestIsNotCounted proves a request answered with the 429
// page is no page view.
func TestRateLimitedRequestIsNotCounted(t *testing.T) {
	t.Parallel()
	fake := &fakeUmami{}
	s := countingServer(t, fake, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"})
	visit(t, s.Handler(), "/en/", nil)
	if rec := visit(t, s.Handler(), "/de/", nil); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second request = %d, want 429", rec.Code)
	}
	closeServer(t, s)
	if got, want := fake.urls(t), []string{"/en/"}; !slices.Equal(got, want) {
		t.Errorf("counted %q, want %q", got, want)
	}
}

// TestForwardedClientIsCountedOnlyBehindATrustedProxy proves the visitor
// behind the ingress is counted with their own masked address when the proxy
// is trusted, and not counted at all when it is not.
func TestForwardedClientIsCountedOnlyBehindATrustedProxy(t *testing.T) {
	t.Parallel()
	behindProxy := http.Header{"X-Forwarded-For": {"198.51.100.7"}}
	// visit sets the public peer address, so the proxy case builds its own.
	fromProxy := func(t *testing.T, h http.Handler) {
		t.Helper()
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/de/", nil)
		req.RemoteAddr = "10.1.2.3:4000"
		req.Header.Set("User-Agent", visitorUA)
		req.Header.Set("X-Forwarded-For", "198.51.100.7")
		h.ServeHTTP(httptest.NewRecorder(), req)
	}

	t.Run("trusted", func(t *testing.T) {
		t.Parallel()
		fake := &fakeUmami{}
		s := countingServer(t, fake, map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8"})
		fromProxy(t, s.Handler())
		closeServer(t, s)
		got := fake.payloads(t)
		if len(got) != 1 || got[0].IP != "198.51.100.0" {
			t.Fatalf("reported %+v, want one view with ip 198.51.100.0", got)
		}
	})

	t.Run("public peer spoofing X-Forwarded-For keeps its own address", func(t *testing.T) {
		t.Parallel()
		fake := &fakeUmami{}
		s := countingServer(t, fake, map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8"})
		visit(t, s.Handler(), "/de/", behindProxy)
		closeServer(t, s)
		got := fake.payloads(t)
		if len(got) != 1 || got[0].IP != "203.0.113.0" {
			t.Fatalf("reported %+v, want one view with the peer's own /24 203.0.113.0", got)
		}
	})

	t.Run("untrusted", func(t *testing.T) {
		t.Parallel()
		fake := &fakeUmami{}
		s := countingServer(t, fake, nil)
		fromProxy(t, s.Handler())
		closeServer(t, s)
		if fake.count() != 0 {
			t.Fatalf("reported %d views, want nothing from a private peer", fake.count())
		}
	})
}

// TestHostnameComesFromSiteURLWithoutAPort proves the reported hostname is
// the host of SITE_URL without its port.
func TestHostnameComesFromSiteURLWithoutAPort(t *testing.T) {
	t.Parallel()
	fake := &fakeUmami{}
	s := countingServer(t, fake, map[string]string{"SITE_URL": "https://ostendorf.test:8443"})
	visit(t, s.Handler(), "/de/", nil)
	closeServer(t, s)

	got := fake.payloads(t)
	if len(got) != 1 || got[0].Hostname != "ostendorf.test" {
		t.Fatalf("reported %+v, want hostname ostendorf.test without a port", got)
	}
}

// TestCountingIsOffWithoutConfiguration proves the site serves normally and
// says once that counting is off.
func TestCountingIsOffWithoutConfiguration(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	s := serverWithLogger(t, nil, slog.New(slog.NewTextHandler(&logs, nil)), options{})
	if rec := visit(t, s.Handler(), "/de/", nil); rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if n := strings.Count(logs.String(), `msg="page view counting" enabled=false`); n != 1 {
		t.Errorf("off line logged %d times, want once: %q", n, logs.String())
	}
	if strings.Contains(logs.String(), "TRUSTED_PROXIES") {
		t.Errorf("a warning about TRUSTED_PROXIES with counting off: %q", logs.String())
	}
}

// TestCountingWithoutTrustedProxiesWarns proves counting on with no trusted
// proxy warns once, since behind an ingress nothing is counted then.
func TestCountingWithoutTrustedProxiesWarns(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name     string
		env      map[string]string
		wantWarn bool
	}{
		{"no trusted proxy", nil, true},
		{"trusted proxy", map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8"}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			var logs bytes.Buffer
			env := map[string]string{
				"UMAMI_URL":        "https://umami.example.test",
				"UMAMI_WEBSITE_ID": testWebsiteID,
			}
			for k, v := range tc.env {
				env[k] = v
			}
			serverWithLogger(t, env, slog.New(slog.NewTextHandler(&logs, nil)), options{})
			if got := strings.Contains(logs.String(), "TRUSTED_PROXIES is empty"); got != tc.wantWarn {
				t.Errorf("warning logged = %v, want %v: %q", got, tc.wantWarn, logs.String())
			}
		})
	}
}
