package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ostendorf-cloud/cv/client"

	"github.com/ostendorf-cloud/ostendorf.dev/cmd/api/internal/content"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

var errNoCopy = errors.New("no copy")

// fakeDocs is a documentSource that answers from fixed values and records
// the languages it was asked for.
type fakeDocs struct {
	mu    sync.Mutex
	docs  map[string]*client.Document
	err   error
	calls []string
}

func (f *fakeDocs) Get(_ context.Context, lang string) (*client.Document, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, lang)
	if f.err != nil {
		return nil, f.err
	}
	return f.docs[lang], nil
}

func (f *fakeDocs) asked() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.calls...)
}

// testDoc is a document with data in every part, including the parts the
// route must not serve.
func testDoc(lang string) *client.Document {
	return &client.Document{
		SchemaVersion: 1,
		Language:      lang,
		Projects:      []client.Project{{ID: "cv-" + lang, GithubRepo: "ostendorf-cloud/cv", Description: "d"}},
		Skills: []client.Skill{{
			ID:   "go",
			Name: "Go",
			Evidence: []client.Evidence{
				{Type: "experience", Ref: "SECRET-EXPERIENCE-REF"},
				{Type: "project", Ref: "cv-" + lang},
			},
		}},
		SkillCategories: []client.SkillCategory{{ID: "lang", Name: "Languages"}},
		Tools:           []client.Tool{{ID: "helm", Name: "Helm", Group: "ops"}},
		Certificates:    []client.Certificate{{ID: "cka-" + lang, Name: "CKA", Issuer: "CNCF", Issued: "2024-05"}},
		Experience:      []client.Experience{{ID: "job", Employer: "SECRET-EMPLOYER"}},
		References:      []client.Reference{{ID: "ref"}},
		Contact:         client.Contact{Email: "secret@example.test"},
	}
}

func errorBody(t *testing.T, body []byte) (code string) {
	t.Helper()
	var env struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &env); err != nil {
		t.Fatalf("body %q is not JSON: %v", body, err)
	}
	return env.Error.Code
}

func TestCVRouteServesTheSiteViewOfEachLanguage(t *testing.T) {
	t.Parallel()

	docs := &fakeDocs{docs: map[string]*client.Document{"de": testDoc("de"), "en": testDoc("en")}}
	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, docs)

	for _, lang := range []string{"de", "en"} {
		t.Run(lang, func(t *testing.T) {
			t.Parallel()

			rec := get(t, a.handler, http.MethodGet, "/api/cv/"+lang)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body)
			}
			if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
				t.Errorf("Content-Type = %q, want JSON", ct)
			}

			var got map[string]json.RawMessage
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatalf("body is not a JSON object: %v", err)
			}
			for _, key := range []string{"schema_version", "language", "projects", "skills", "skill_categories", "tools", "certificates"} {
				if _, ok := got[key]; !ok {
					t.Errorf("key %q is missing from %s", key, rec.Body)
				}
			}
			if string(got["language"]) != `"`+lang+`"` {
				t.Errorf("language = %s, want %q", got["language"], lang)
			}
			if !strings.Contains(string(got["projects"]), "cv-"+lang) {
				t.Errorf("projects = %s, want the %s project", got["projects"], lang)
			}

			var certs []map[string]any
			if err := json.Unmarshal(got["certificates"], &certs); err != nil {
				t.Fatalf("certificates = %s, want a JSON array: %v", got["certificates"], err)
			}
			want := map[string]any{
				"id": "cka-" + lang, "name": "CKA", "issuer": "CNCF", "issued": "2024-05", "valid_until": nil,
			}
			if len(certs) != 1 || !reflect.DeepEqual(certs[0], want) {
				t.Errorf("certificates = %v, want [%v]", certs, want)
			}
		})
	}
}

func TestCVRouteServesNothingBeyondTheSiteView(t *testing.T) {
	t.Parallel()

	docs := &fakeDocs{docs: map[string]*client.Document{"en": testDoc("en")}}
	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, docs)

	rec := get(t, a.handler, http.MethodGet, "/api/cv/en")
	for _, leaked := range []string{
		"SECRET-EMPLOYER", "secret@example.test", "experience", "references", "contact",
		"SECRET-EXPERIENCE-REF",
	} {
		if strings.Contains(rec.Body.String(), leaked) {
			t.Errorf("body carries %q: %s", leaked, rec.Body)
		}
	}
}

func TestNewCVResponseServesProjectAndCertificateEvidenceOnly(t *testing.T) {
	t.Parallel()

	doc := &client.Document{
		SchemaVersion: 1,
		Language:      "en",
		Skills: []client.Skill{
			{ID: "mixed", Evidence: []client.Evidence{
				{Type: "experience", Ref: "job-1"},
				{Type: "project", Ref: "cv"},
				{Type: "experience", Ref: "job-2"},
				{Type: "certificate", Ref: "cka"},
			}},
			{ID: "experience-only", Evidence: []client.Evidence{{Type: "experience", Ref: "job-1"}}},
			{ID: "unknown-type", Evidence: []client.Evidence{{Type: "volunteering", Ref: "v"}}},
			{ID: "none"},
			{ID: "empty-list", Evidence: []client.Evidence{}},
		},
	}

	got := newCVResponse(doc)

	want := map[string][]client.Evidence{
		"mixed":           {{Type: "project", Ref: "cv"}, {Type: "certificate", Ref: "cka"}},
		"experience-only": nil,
		"unknown-type":    nil,
		"none":            nil,
		"empty-list":      {},
	}
	if len(got.Skills) != len(want) {
		t.Fatalf("skills = %d, want %d", len(got.Skills), len(want))
	}
	for _, skill := range got.Skills {
		if !reflect.DeepEqual(skill.Evidence, want[skill.ID]) {
			t.Errorf("skill %q evidence = %#v, want %#v", skill.ID, skill.Evidence, want[skill.ID])
		}
	}

	// A skill left with no evidence encodes like one that had none from cvd.
	body, err := json.Marshal(got)
	if err != nil {
		t.Fatalf("json.Marshal() error = %v", err)
	}
	var decoded struct {
		Skills []struct {
			ID       string          `json:"id"`
			Evidence json.RawMessage `json:"evidence"`
		} `json:"skills"`
	}
	if err := json.Unmarshal(body, &decoded); err != nil {
		t.Fatalf("body is not JSON: %v", err)
	}
	encoded := map[string]string{}
	for _, skill := range decoded.Skills {
		encoded[skill.ID] = string(skill.Evidence)
	}
	if encoded["experience-only"] != encoded["none"] || encoded["none"] != "null" {
		t.Errorf("evidence of experience-only = %s and none = %s, want both null",
			encoded["experience-only"], encoded["none"])
	}
}

func TestNewCVResponseLeavesTheCachedDocumentAlone(t *testing.T) {
	t.Parallel()

	doc := testDoc("en")
	before := testDoc("en")

	got := newCVResponse(doc)
	got.Skills[0].Evidence[0].Ref = "changed"

	if !reflect.DeepEqual(doc, before) {
		t.Errorf("the document changed: %#v, want %#v", doc.Skills, before.Skills)
	}
}

func TestCVRouteEncodesEmptyPartsAsEmptyArrays(t *testing.T) {
	t.Parallel()

	docs := &fakeDocs{docs: map[string]*client.Document{"en": {SchemaVersion: 1, Language: "en"}}}
	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, docs)

	rec := get(t, a.handler, http.MethodGet, "/api/cv/en")
	if strings.Contains(rec.Body.String(), "null") {
		t.Errorf("body holds null: %s", rec.Body)
	}
}

func TestCVRouteRefusesAnUnknownLanguageWithoutAskingTheSource(t *testing.T) {
	t.Parallel()

	docs := &fakeDocs{docs: map[string]*client.Document{"en": testDoc("en")}}
	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, docs)

	for _, lang := range []string{"fr", "EN", "en%2Fx", "%2e%2e"} {
		rec := get(t, a.handler, http.MethodGet, "/api/cv/"+lang)
		if rec.Code != http.StatusNotFound {
			t.Errorf("GET /api/cv/%s = %d, want 404", lang, rec.Code)
		}
		if code := errorBody(t, rec.Body.Bytes()); code != "not_found" {
			t.Errorf("GET /api/cv/%s error code = %q, want not_found", lang, code)
		}
	}
	if got := docs.asked(); len(got) != 0 {
		t.Errorf("the source was asked for %v, want nothing", got)
	}
}

func TestCVRouteAnswersTheUnavailablePlaceholderWithoutACopy(t *testing.T) {
	t.Parallel()

	a, logs := newTestApp(t, apiconfig.Config{})

	rec := get(t, a.handler, http.MethodGet, "/api/cv/en")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
	if got := rec.Header().Get("Retry-After"); got != "30" {
		t.Errorf("Retry-After = %q, want 30", got)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want JSON", ct)
	}
	if code := errorBody(t, rec.Body.Bytes()); code != "unavailable" {
		t.Errorf("error code = %q, want unavailable", code)
	}
	if strings.Contains(rec.Body.String(), errNoCopy.Error()) {
		t.Errorf("the body carries the cause: %s", rec.Body)
	}
	// The access log has the request. The failed read was the store's to log,
	// so the route adds no error line of its own.
	if strings.Contains(logs.String(), "level=ERROR") {
		t.Errorf("the route logged an error line:\n%s", logs.String())
	}
}

func TestCVRouteTreatsANilDocumentAsNoCopy(t *testing.T) {
	t.Parallel()

	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, &fakeDocs{})
	if rec := get(t, a.handler, http.MethodGet, "/api/cv/en"); rec.Code != http.StatusServiceUnavailable {
		t.Errorf("status = %d, want 503", rec.Code)
	}
}

func TestCVRouteAllowsOnlyGet(t *testing.T) {
	t.Parallel()

	a, _ := newTestApp(t, apiconfig.Config{})
	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodDelete} {
		rec := get(t, a.handler, method, "/api/cv/en")
		if rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s status = %d, want 405", method, rec.Code)
		}
		if got := rec.Header().Get("Allow"); got != "GET, HEAD" {
			t.Errorf("%s Allow = %q, want %q", method, got, "GET, HEAD")
		}
		if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
			t.Errorf("%s Content-Type = %q, want JSON", method, ct)
		}
	}
}

func TestCVRouteLeavesTheOtherPathsA404(t *testing.T) {
	t.Parallel()

	a, _ := newTestApp(t, apiconfig.Config{})
	for _, path := range []string{"/api/cv", "/api/cv/", "/api/cv/en/extra", "/api/cvs/en"} {
		if rec := get(t, a.handler, http.MethodGet, path); rec.Code != http.StatusNotFound {
			t.Errorf("GET %s = %d, want 404", path, rec.Code)
		}
	}
}

// sourceStub answers every read of one language from a queue.
type sourceStub struct {
	mu      sync.Mutex
	results []client.Result
	errs    []error
}

func (s *sourceStub) Get(_ context.Context, _ string) (client.Result, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.results) == 0 {
		return client.Result{}, errors.New("no reply queued")
	}
	res, err := s.results[0], s.errs[0]
	s.results, s.errs = s.results[1:], s.errs[1:]
	return res, err
}

// TestCVRouteServesTheStaleCopyWhenCVDFails runs the route over the real
// store: a copy that has expired is still served while cvd fails, and a
// store that never read anything answers the 503 placeholder.
func TestCVRouteServesTheStaleCopyWhenCVDFails(t *testing.T) {
	t.Parallel()

	var mu sync.Mutex
	now := time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC)
	clock := func() time.Time {
		mu.Lock()
		defer mu.Unlock()
		return now
	}

	good := &sourceStub{
		results: []client.Result{{Document: testDoc("en"), ETag: `"v1"`}, {}},
		errs:    []error{nil, errors.New("cvd is down")},
	}
	empty := &sourceStub{}
	store := content.New(content.Options{
		Sources: map[string]content.Source{content.LangEN: good, content.LangDE: empty},
		TTL:     time.Minute,
		Now:     clock,
	})
	a, _ := newTestAppWithDocs(t, apiconfig.Config{}, store)

	if rec := get(t, a.handler, http.MethodGet, "/api/cv/en"); rec.Code != http.StatusOK {
		t.Fatalf("first read status = %d, want 200: %s", rec.Code, rec.Body)
	}

	// The copy expires and the refresh fails: the next requests still get it.
	mu.Lock()
	now = now.Add(time.Hour)
	mu.Unlock()
	for range 2 {
		rec := get(t, a.handler, http.MethodGet, "/api/cv/en")
		if rec.Code != http.StatusOK {
			t.Fatalf("stale read status = %d, want 200: %s", rec.Code, rec.Body)
		}
		if !strings.Contains(rec.Body.String(), "cv-en") {
			t.Errorf("stale body lacks the copy: %s", rec.Body)
		}
	}

	// German never had a successful read.
	rec := get(t, a.handler, http.MethodGet, "/api/cv/de")
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") != "30" {
		t.Errorf("de status = %d, Retry-After = %q, want 503 and 30", rec.Code, rec.Header().Get("Retry-After"))
	}
}

// appFromEnv builds the API the way main does: the environment through
// apiconfig.Load, the store through content.FromConfig. httpClient is the
// HTTP client of the store, nil for the default.
func appFromEnv(t *testing.T, env map[string]string, httpClient *http.Client) *app {
	t.Helper()

	cfg, err := apiconfig.Load(func(key string) string { return env[key] })
	if err != nil {
		t.Fatalf("apiconfig.Load() error = %v, want the API to start", err)
	}
	store, err := content.FromConfig(cfg.CVD, httpClient, slog.New(slog.DiscardHandler))
	if err != nil {
		t.Fatalf("content.FromConfig() error = %v, want the API to start", err)
	}
	a, _ := newTestAppWithDocs(t, cfg, store)
	return a
}

func TestCVRouteAnswersNotConfiguredWhenNoCVDIsSet(t *testing.T) {
	t.Parallel()

	a := appFromEnv(t, nil, nil)

	for _, lang := range []string{"de", "en"} {
		rec := get(t, a.handler, http.MethodGet, "/api/cv/"+lang)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("GET /api/cv/%s status = %d, want 503: %s", lang, rec.Code, rec.Body)
		}
		if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
			t.Errorf("Content-Type = %q, want JSON", ct)
		}
		if code := errorBody(t, rec.Body.Bytes()); code != "not_configured" {
			t.Errorf("error code = %q, want not_configured", code)
		}
		if got := rec.Header().Get("Retry-After"); got != "" {
			t.Errorf("Retry-After = %q, want none: a retry does not help", got)
		}
	}

	// An unknown language stays a 404, with or without a cvd.
	if rec := get(t, a.handler, http.MethodGet, "/api/cv/fr"); rec.Code != http.StatusNotFound {
		t.Errorf("GET /api/cv/fr status = %d, want 404", rec.Code)
	}
}

func TestAPIWithoutCVDStaysHealthyAndReady(t *testing.T) {
	t.Parallel()

	a := appFromEnv(t, nil, nil)

	get(t, a.handler, http.MethodGet, "/api/cv/en")
	for _, path := range []string{"/healthz", "/readyz"} {
		if rec := get(t, a.admin, http.MethodGet, path); rec.Code != http.StatusOK {
			t.Errorf("GET %s = %d, want 200", path, rec.Code)
		}
	}
}

func TestCVRouteReadsFromCVDWhenItIsSet(t *testing.T) {
	t.Parallel()

	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("ETag", `"v1"`)
		fmt.Fprintf(w, `{"schema_version":1,"language":%q,"projects":[{"id":"cv-%[1]s"}]}`, r.URL.Query().Get("lang"))
	}))
	t.Cleanup(srv.Close)

	a := appFromEnv(t, map[string]string{"CVD_URL": srv.URL}, srv.Client())

	rec := get(t, a.handler, http.MethodGet, "/api/cv/de")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), "cv-de") {
		t.Errorf("body lacks the document of cvd: %s", rec.Body)
	}
	if hits.Load() != 1 {
		t.Errorf("cvd was called %d times, want 1", hits.Load())
	}
}

func TestCVRouteWithAFailingCVDIsUnavailableNotNotConfigured(t *testing.T) {
	t.Parallel()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	t.Cleanup(srv.Close)

	a := appFromEnv(t, map[string]string{"CVD_URL": srv.URL}, srv.Client())

	rec := get(t, a.handler, http.MethodGet, "/api/cv/en")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
	if code := errorBody(t, rec.Body.Bytes()); code != "unavailable" {
		t.Errorf("error code = %q, want unavailable", code)
	}
}
