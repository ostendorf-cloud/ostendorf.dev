package main

import (
	"bytes"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"sync"
	"testing"

	"github.com/ostendorf-cloud/govue/frontend"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/embedfs"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/frontendconfig"
)

const (
	visitorUA = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0"
	// visitorAddr is a documentation address that counts as public.
	visitorAddr = "203.0.113.7:4000"
)

// build is the real embedded build, the bytes the image serves.
func build(t *testing.T) fs.FS {
	t.Helper()
	b, err := embedfs.Subtree(distFS, "dist")
	if err != nil {
		t.Fatalf("embedfs.Subtree() error = %v; run task web:build and task prerender first", err)
	}
	return b
}

// fixtureOperator is the operator every test server runs as: invented
// values on the reserved example.test domain, never a real person. A test
// that needs another operator passes the variables in env.
var fixtureOperator = map[string]string{
	"OPERATOR_NAME":        "Erika Example",
	"OPERATOR_STREET":      "1 Example Street",
	"OPERATOR_POSTAL_CODE": "00000",
	"OPERATOR_CITY":        "Exampletown",
	"OPERATOR_EMAIL":       "operator@example.test",
}

// withOperator is env with the fixture operator under it.
func withOperator(env map[string]string) map[string]string {
	merged := map[string]string{}
	for k, v := range fixtureOperator {
		merged[k] = v
	}
	for k, v := range env {
		merged[k] = v
	}
	return merged
}

func loadConfig(t *testing.T, env map[string]string) frontendconfig.Config {
	t.Helper()
	env = withOperator(env)
	cfg, err := frontendconfig.Load(func(k string) string { return env[k] })
	if err != nil {
		t.Fatalf("frontendconfig.Load() error = %v", err)
	}
	return cfg
}

func serverWithLogger(t *testing.T, env map[string]string, logger *slog.Logger, o options) *frontend.Server {
	t.Helper()
	s, err := newServer(loadConfig(t, env), build(t), logger, o)
	if err != nil {
		t.Fatalf("newServer() error = %v", err)
	}
	return s
}

func server(t *testing.T, env map[string]string, o options) *frontend.Server {
	t.Helper()
	return serverWithLogger(t, env, slog.New(slog.DiscardHandler), o)
}

func visit(t *testing.T, h http.Handler, target string, header http.Header) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil)
	req.RemoteAddr = visitorAddr
	req.Header.Set("User-Agent", visitorUA)
	for k, v := range header {
		req.Header[k] = v
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// TestSecurityHeadersAndPolicy proves pages and the 404 page carry govue's
// default security headers, the content security policy included.
func TestSecurityHeadersAndPolicy(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()
	for _, tc := range []struct {
		name   string
		path   string
		status int
	}{
		{"home", "/en/", http.StatusOK},
		{"legal page", "/de/imprint", http.StatusOK},
		{"404 page", "/en/nope", http.StatusNotFound},
		{"path outside any language", "/nope", http.StatusNotFound},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			rec := visit(t, h, tc.path, nil)
			if rec.Code != tc.status {
				t.Fatalf("GET %s status = %d, want %d", tc.path, rec.Code, tc.status)
			}
			header := rec.Header()
			if got := header.Get("X-Frame-Options"); got != "DENY" {
				t.Errorf("X-Frame-Options = %q, want DENY", got)
			}
			if got := header.Get("X-Content-Type-Options"); got != "nosniff" {
				t.Errorf("X-Content-Type-Options = %q, want nosniff", got)
			}
			if got := header.Get("Strict-Transport-Security"); !strings.HasPrefix(got, "max-age=") {
				t.Errorf("Strict-Transport-Security = %q, want a max-age", got)
			}
			if got := header.Get("Content-Security-Policy"); !strings.Contains(got, "default-src") {
				t.Errorf("Content-Security-Policy = %q, want a policy", got)
			}
		})
	}
}

// TestPlainHTTPDropsOnlyHSTS proves ALLOW_PLAIN_HTTP removes only
// Strict-Transport-Security.
func TestPlainHTTPDropsOnlyHSTS(t *testing.T) {
	t.Parallel()
	h := server(t, map[string]string{"ALLOW_PLAIN_HTTP": "true"}, options{}).Handler()
	rec := visit(t, h, "/en/", nil)
	if got := rec.Header().Get("Strict-Transport-Security"); got != "" {
		t.Errorf("Strict-Transport-Security = %q with ALLOW_PLAIN_HTTP, want none", got)
	}
	if rec.Header().Get("X-Frame-Options") != "DENY" || rec.Header().Get("Content-Security-Policy") == "" {
		t.Error("other security headers are missing")
	}
}

// TestRootFollowsTheVisitorsLanguage proves English is the default and an
// Accept-Language of German sends / to the German home page.
func TestRootFollowsTheVisitorsLanguage(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()
	for name, tc := range map[string]struct {
		header http.Header
		want   string
	}{
		"no header":        {nil, "/en/"},
		"german":           {http.Header{"Accept-Language": {"de"}}, "/de/"},
		"unsupported":      {http.Header{"Accept-Language": {"fr"}}, "/en/"},
		"english with q":   {http.Header{"Accept-Language": {"en-GB,en;q=0.9"}}, "/en/"},
		"german over many": {http.Header{"Accept-Language": {"fr,de;q=0.8,en;q=0.5"}}, "/de/"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			rec := visit(t, h, "/", tc.header)
			if rec.Code != http.StatusFound || rec.Header().Get("Location") != tc.want {
				t.Errorf("GET / = %d %q, want 302 %q", rec.Code, rec.Header().Get("Location"), tc.want)
			}
		})
	}
}

// TestLegalPathsRedirectToTheLanguagePage pins govue's redirect set through
// the real handler: the short paths follow the visitor, the German aliases
// always go to German, and every target answers 200.
func TestLegalPathsRedirectToTheLanguagePage(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()
	for _, tc := range []struct {
		name   string
		target string
		header http.Header
		want   string
	}{
		{"imprint without a header", "/imprint", nil, "/en/imprint"},
		{"imprint german browser", "/imprint", http.Header{"Accept-Language": {"de-DE,de;q=0.9"}}, "/de/imprint"},
		{"imprint trailing slash", "/imprint/", nil, "/en/imprint"},
		{"privacy english browser", "/privacy", http.Header{"Accept-Language": {"en"}}, "/en/privacy"},
		{"privacy german browser", "/privacy", http.Header{"Accept-Language": {"de"}}, "/de/privacy"},
		{"impressum is always german", "/impressum", http.Header{"Accept-Language": {"en"}}, "/de/imprint"},
		{"datenschutz is always german", "/datenschutz", http.Header{"Accept-Language": {"en"}}, "/de/privacy"},
		{"datenschutzerklaerung", "/datenschutzerklaerung", http.Header{"Accept-Language": {"en"}}, "/de/privacy"},
		{"datenschutzerklaerung slash", "/datenschutzerklaerung/", nil, "/de/privacy"},
		{"query is dropped", "/impressum?next=//evil.example", nil, "/de/imprint"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			rec := visit(t, h, tc.target, tc.header)
			if rec.Code != http.StatusFound {
				t.Fatalf("status = %d, want 302", rec.Code)
			}
			if got := rec.Header().Get("Location"); got != tc.want {
				t.Fatalf("Location = %q, want %q", got, tc.want)
			}
			if got := rec.Header().Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control = %q, want no-store", got)
			}
			if page := visit(t, h, tc.want, nil); page.Code != http.StatusOK {
				t.Errorf("the redirect target %s answers %d, want 200", tc.want, page.Code)
			}
		})
	}
}

// TestSiteWithoutTermsHasNoTermsRoutes pins that this site has no terms
// page: /terms and /agb are not registered and fall to the 404 page.
func TestSiteWithoutTermsHasNoTermsRoutes(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()
	for _, target := range []string{"/terms", "/agb", "/de/terms", "/en/terms"} {
		if rec := visit(t, h, target, nil); rec.Code != http.StatusNotFound {
			t.Errorf("GET %s = %d, want 404", target, rec.Code)
		}
	}
}

// TestPagesAreServedWithoutATrailingSlash pins the canonical path of every
// page but the home page and the redirect from its slash form.
func TestPagesAreServedWithoutATrailingSlash(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()
	for _, target := range []string{"/de/imprint", "/en/imprint", "/de/privacy", "/en/privacy"} {
		if rec := visit(t, h, target, nil); rec.Code != http.StatusOK {
			t.Errorf("GET %s = %d, want 200", target, rec.Code)
		}
		rec := visit(t, h, target+"/", nil)
		if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != target {
			t.Errorf("GET %s/ = %d to %q, want 301 to %s", target, rec.Code, rec.Header().Get("Location"), target)
		}
	}
	for _, code := range languages {
		if rec := visit(t, h, "/"+code+"/", nil); rec.Code != http.StatusOK {
			t.Errorf("GET /%s/ = %d, want 200", code, rec.Code)
		}
	}
}

// TestRobotsNamesTheBuildOrigin proves robots.txt names the sitemap of the
// origin the build was made with, whatever SITE_URL says.
func TestRobotsNamesTheBuildOrigin(t *testing.T) {
	t.Parallel()
	h := server(t, map[string]string{"SITE_URL": "https://other.example.test"}, options{}).Handler()
	rec := visit(t, h, "/robots.txt", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /robots.txt = %d, want 200", rec.Code)
	}
	if want := "Sitemap: " + frontendconfig.DefaultSiteURL + "/sitemap.xml"; !strings.Contains(rec.Body.String(), want) {
		t.Errorf("robots.txt = %q, want %q", rec.Body.String(), want)
	}
	if strings.Contains(visit(t, h, "/sitemap.xml", nil).Body.String(), "other.example.test") {
		t.Error("the sitemap carries SITE_URL, want the build origin")
	}
}

// TestThemeColorsMatchTheTheme proves the two browser bar colours are the
// two ends of --color-bg in the theme, and that every page carries one tag
// per mode.
func TestThemeColorsMatchTheTheme(t *testing.T) {
	t.Parallel()
	css, err := os.ReadFile("../../web/src/theme/ostendorf-dev.css")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`--color-bg:\s*light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)`).FindSubmatch(css)
	if m == nil {
		t.Fatal("ostendorf-dev.css declares no --color-bg as light-dark(<hex>, <hex>)")
	}
	if string(m[1]) != themeColorLight || string(m[2]) != themeColorDark {
		t.Errorf("theme colours %s/%s, want the theme's %s/%s", themeColorLight, themeColorDark, m[1], m[2])
	}
	page := visit(t, server(t, nil, options{}).Handler(), "/en/", nil).Body.String()
	for _, tag := range []string{
		`<meta name="theme-color" content="` + themeColorLight + `" media="(prefers-color-scheme: light)">`,
		`<meta name="theme-color" content="` + themeColorDark + `" media="(prefers-color-scheme: dark)">`,
	} {
		if !strings.Contains(page, tag) {
			t.Errorf("page lacks %s", tag)
		}
	}
}

// TestRateLimitAnswersAPageInTheVisitorsLanguage proves a client over the
// burst gets the 429 page, in the language of its path or of Accept-Language
// at /, and that a path outside the pages keeps govue's JSON answer.
func TestRateLimitAnswersAPageInTheVisitorsLanguage(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name     string
		target   string
		header   http.Header
		wantLang string
		wantHTML bool
	}{
		{"german page", "/de/imprint", nil, "de", true},
		{"english page", "/en/", nil, "en", true},
		{"root follows Accept-Language", "/", http.Header{"Accept-Language": {"de"}}, "de", true},
		{"root defaults to english", "/", nil, "en", true},
		{"root with an unsupported language", "/", http.Header{"Accept-Language": {"fr"}}, "en", true},
		{"asset keeps the JSON answer", "/assets/app.js", nil, "", false},
		{"path outside a language keeps the JSON answer", "/nope", nil, "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			h := server(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
			// The first request spends the burst, whatever it answers.
			visit(t, h, "/en/", nil)
			rec := visit(t, h, tc.target, tc.header)
			if rec.Code != http.StatusTooManyRequests {
				t.Fatalf("GET %s status = %d, want 429", tc.target, rec.Code)
			}
			if rec.Header().Get("Retry-After") == "" {
				t.Error("Retry-After is missing")
			}
			ct := rec.Header().Get("Content-Type")
			if !tc.wantHTML {
				if !strings.HasPrefix(ct, "application/json") {
					t.Errorf("Content-Type = %q, want JSON", ct)
				}
				return
			}
			if !strings.HasPrefix(ct, "text/html") {
				t.Errorf("Content-Type = %q, want HTML", ct)
			}
			if want := `lang="` + tc.wantLang + `"`; !strings.Contains(rec.Body.String(), want) {
				t.Errorf("body = %q, want %s", rec.Body.String(), want)
			}
			if !strings.Contains(rec.Body.String(), tooManyText(tc.wantLang, fixtureOperator["OPERATOR_EMAIL"])) {
				t.Errorf("body = %q, want the %s text", rec.Body.String(), tc.wantLang)
			}
		})
	}
}

// TestRateLimitIsPerClient proves one client's burst does not limit another.
func TestRateLimitIsPerClient(t *testing.T) {
	t.Parallel()
	h := server(t, map[string]string{"RATE_LIMIT_BURST": "1", "RATE_LIMIT_PER": "1h"}, options{}).Handler()
	visit(t, h, "/en/", nil)
	if rec := visit(t, h, "/en/", nil); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second request = %d, want 429", rec.Code)
	}
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/en/", nil)
	req.RemoteAddr = "198.51.100.9:4000"
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Errorf("another client = %d, want 200", rec.Code)
	}
}

// requestLines returns the access log lines of a buffer.
func requestLines(logs *bytes.Buffer) []string {
	var out []string
	for line := range strings.SplitSeq(logs.String(), "\n") {
		if strings.Contains(line, "request handled") {
			out = append(out, line)
		}
	}
	return out
}

// TestAccessLogWritesOneLinePerRequestWithThePatternOnly proves, through the
// real handler, one line per request with the route pattern, never the raw
// path or query, no user agent and no referrer.
func TestAccessLogWritesOneLinePerRequestWithThePatternOnly(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	s := serverWithLogger(t, nil, slog.New(slog.NewTextHandler(&logs, nil)), options{})

	rec := visit(t, s.Handler(), "/de/imprint?token=s3cr3t-token", http.Header{
		"Referer": {"https://other.example.test/s3cr3t-path"},
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}

	lines := requestLines(&logs)
	if len(lines) != 1 {
		t.Fatalf("got %d access log lines, want 1: %q", len(lines), logs.String())
	}
	line := lines[0]
	for _, want := range []string{"method=GET", "status=200", "bytes=", "duration_ms=", "client=203.0.113.7", "request_id="} {
		if !strings.Contains(line, want) {
			t.Errorf("line lacks %q: %s", want, line)
		}
	}
	if !strings.Contains(line, "route=") || strings.Contains(line, "route=unmatched") {
		t.Errorf("line carries no route pattern: %s", line)
	}
	for _, leak := range []string{"s3cr3t", "token", "?", "Firefox", "Mozilla", "user_agent", "other.example", "referrer", "referer"} {
		if strings.Contains(line, leak) {
			t.Errorf("line leaks %q: %s", leak, line)
		}
	}
}

// TestAccessLogResolvesTheClientBehindATrustedProxy proves the visitor
// address, not the proxy's, is logged when the peer is a trusted proxy, and
// that a public peer cannot spoof it.
func TestAccessLogResolvesTheClientBehindATrustedProxy(t *testing.T) {
	t.Parallel()
	env := map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8"}

	t.Run("trusted proxy", func(t *testing.T) {
		t.Parallel()
		var logs bytes.Buffer
		s := serverWithLogger(t, env, slog.New(slog.NewTextHandler(&logs, nil)), options{})
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/de/", nil)
		req.RemoteAddr = "10.1.2.3:4000"
		req.Header.Set("X-Forwarded-For", "198.51.100.7")
		s.Handler().ServeHTTP(httptest.NewRecorder(), req)
		lines := requestLines(&logs)
		if len(lines) != 1 || !strings.Contains(lines[0], "client=198.51.100.7") || strings.Contains(lines[0], "10.1.2.3") {
			t.Fatalf("lines = %q, want one with client=198.51.100.7", lines)
		}
	})

	t.Run("public peer spoofing the header", func(t *testing.T) {
		t.Parallel()
		var logs bytes.Buffer
		s := serverWithLogger(t, env, slog.New(slog.NewTextHandler(&logs, nil)), options{})
		visit(t, s.Handler(), "/de/", http.Header{"X-Forwarded-For": {"198.51.100.7"}})
		lines := requestLines(&logs)
		if len(lines) != 1 || !strings.Contains(lines[0], "client=203.0.113.7") || strings.Contains(lines[0], "198.51.100.7") {
			t.Fatalf("lines = %q, want one with the peer's own address", lines)
		}
	})
}

// TestAccessLogNeverLogsAnUnknownPath proves a 404 on a path carrying an id
// is logged without the path.
func TestAccessLogNeverLogsAnUnknownPath(t *testing.T) {
	t.Parallel()
	var logs bytes.Buffer
	s := serverWithLogger(t, nil, slog.New(slog.NewTextHandler(&logs, nil)), options{})
	visit(t, s.Handler(), "/de/reset/s3cr3t-token/", nil)
	lines := requestLines(&logs)
	if len(lines) != 1 {
		t.Fatalf("got %d lines, want 1: %q", len(lines), logs.String())
	}
	if strings.Contains(lines[0], "s3cr3t") || strings.Contains(lines[0], "reset") {
		t.Errorf("line leaks the path: %s", lines[0])
	}
}

// TestNoResponseSetsACookie proves the privacy text's claim that the site sets
// no cookie, not even for the language: pages, the redirects at the short
// paths, a revalidation, an unknown path and an asset carry no Set-Cookie.
func TestNoResponseSetsACookie(t *testing.T) {
	t.Parallel()
	h := server(t, nil, options{}).Handler()

	assets, err := fs.Glob(build(t), "assets/*.js")
	if err != nil || len(assets) == 0 {
		t.Fatalf("no built asset found: %v, %v", assets, err)
	}

	for name, tc := range map[string]struct {
		target string
		header http.Header
	}{
		"root":                 {"/", nil},
		"root in german":       {"/", http.Header{"Accept-Language": {"de"}}},
		"english home":         {"/en/", nil},
		"german home":          {"/de/", nil},
		"english privacy":      {"/en/privacy", nil},
		"german privacy":       {"/de/privacy", nil},
		"english imprint":      {"/en/imprint", nil},
		"german imprint":       {"/de/imprint", nil},
		"short privacy":        {"/privacy", http.Header{"Accept-Language": {"de"}}},
		"short imprint":        {"/imprint", http.Header{"Accept-Language": {"de"}}},
		"german legal alias":   {"/impressum", nil},
		"unknown path":         {"/en/nope", nil},
		"unknown, no language": {"/nope", nil},
		"robots":               {"/robots.txt", nil},
		"sitemap":              {"/sitemap.xml", nil},
		"asset":                {"/" + assets[0], nil},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			rec := visit(t, h, tc.target, tc.header)
			if got := rec.Result().Header.Values("Set-Cookie"); len(got) != 0 {
				t.Errorf("GET %s (%d) sets a cookie: %q", tc.target, rec.Code, got)
			}
		})
	}

	t.Run("revalidation", func(t *testing.T) {
		t.Parallel()
		first := visit(t, h, "/en/privacy", nil)
		etag := first.Header().Get("ETag")
		if etag == "" {
			t.Skip("the page carries no ETag")
		}
		rec := visit(t, h, "/en/privacy", http.Header{"If-None-Match": {etag}})
		if rec.Code != http.StatusNotModified {
			t.Fatalf("GET /en/privacy with its ETag = %d, want 304", rec.Code)
		}
		if got := rec.Result().Header.Values("Set-Cookie"); len(got) != 0 {
			t.Errorf("the 304 sets a cookie: %q", got)
		}
	})
}

// TestAPIPathAnswers404WithoutTheDevProxy proves /api/ is the 404 of
// production without FRONTEND_DEV_API_PROXY: nothing is forwarded.
func TestAPIPathAnswers404WithoutTheDevProxy(t *testing.T) {
	t.Parallel()
	transport := &recordingTransport{}
	h := server(t, nil, options{devAPITransport: transport}).Handler()
	for _, target := range []string{"/api/", "/api/v1/anything"} {
		if rec := visit(t, h, target, nil); rec.Code != http.StatusNotFound {
			t.Errorf("GET %s status = %d, want 404", target, rec.Code)
		}
	}
	if transport.calls() != 0 {
		t.Errorf("the API was called %d times, want none", transport.calls())
	}
}

// TestDevProxyForwardsTheAPI proves the development switch forwards /api/ to
// the API container, so a compose stack has one browser origin.
func TestDevProxyForwardsTheAPI(t *testing.T) {
	t.Parallel()
	transport := &recordingTransport{}
	h := server(t, map[string]string{"FRONTEND_DEV_API_PROXY": "http://api:8080"},
		options{devAPITransport: transport}).Handler()
	rec := visit(t, h, "/api/v1/anything", nil)
	if rec.Code != http.StatusOK || transport.calls() != 1 {
		t.Fatalf("GET /api/v1/anything = %d with %d calls, want 200 and one", rec.Code, transport.calls())
	}
	if got := transport.lastURL(); got != "http://api:8080/api/v1/anything" {
		t.Errorf("forwarded to %q", got)
	}
}

// TestDevProxyNeverForwardsAPage proves the proxy takes /api/ only: a page
// is still served from the build.
func TestDevProxyNeverForwardsAPage(t *testing.T) {
	t.Parallel()
	transport := &recordingTransport{}
	h := server(t, map[string]string{"FRONTEND_DEV_API_PROXY": "http://api:8080"},
		options{devAPITransport: transport}).Handler()
	if rec := visit(t, h, "/en/", nil); rec.Code != http.StatusOK {
		t.Errorf("GET /en/ = %d, want 200", rec.Code)
	}
	if transport.calls() != 0 {
		t.Errorf("the API was called %d times for a page, want none", transport.calls())
	}
}

type recordingTransport struct {
	mu   sync.Mutex
	urls []string
}

func (r *recordingTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	r.mu.Lock()
	r.urls = append(r.urls, req.URL.String())
	r.mu.Unlock()
	return &http.Response{
		StatusCode: http.StatusOK,
		Header:     http.Header{"Content-Type": {"application/json"}},
		Body:       io.NopCloser(strings.NewReader(`{}`)), Request: req,
	}, nil
}

func (r *recordingTransport) calls() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.urls)
}

func (r *recordingTransport) lastURL() string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.urls[len(r.urls)-1]
}
