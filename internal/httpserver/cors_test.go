// SPDX-License-Identifier: Apache-2.0

package httpserver_test

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/httpserver"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/ratelimit"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

func corsHandler(t *testing.T, crossOrigin string) http.Handler {
	t.Helper()
	svc, err := contact.New(contact.Config{
		From: "ostendorf.dev <no-reply@example.org>", Origin: origin,
		ChallengeLimiter: ratelimit.New(10, time.Minute, 10),
		SubmitLimiter:    ratelimit.New(10, time.Minute, 10),
		MailLimiter:      ratelimit.New(10, time.Minute, 1),
	})
	if err != nil {
		t.Fatal(err)
	}
	h, err := httpserver.New(httpserver.Options{
		Contact: svc, CrossOrigin: crossOrigin, Logger: slog.New(slog.DiscardHandler),
		Data: &fakeData{projects: map[string]sitedata.Resource{"en": {Body: []byte(`{"items":[]}`), ETag: `"en"`}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func corsRequest(h http.Handler, method, path, from string) *httptest.ResponseRecorder {
	r := httptest.NewRequestWithContext(context.Background(), method, path, nil)
	if from != "" {
		r.Header.Set("Origin", from)
	}
	if method == http.MethodOptions {
		r.Header.Set("Access-Control-Request-Method", http.MethodPost)
		r.Header.Set("Access-Control-Request-Headers", "content-type")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

func TestOwnHostAllowsOnlyTheOriginOfThePage(t *testing.T) {
	t.Parallel()
	h := corsHandler(t, origin)
	for _, tc := range []struct {
		name, method, path string
		status             int
		methods            string
	}{
		{"data", http.MethodGet, "/v1/projects?lang=en", http.StatusOK, ""},
		{"refused data", http.MethodGet, "/v1/projects?lang=fr", http.StatusBadRequest, ""},
		{"refused message", http.MethodPost, "/v1/contact-messages", http.StatusServiceUnavailable, ""},
		{"preflight of data", http.MethodOptions, "/v1/cv", http.StatusNoContent, "GET, HEAD"},
		{"preflight of a message", http.MethodOptions, "/v1/contact-messages", http.StatusNoContent, "POST"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			rec := corsRequest(h, tc.method, tc.path, origin)
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.status, rec.Body)
			}
			got := rec.Header()
			if got.Get("Access-Control-Allow-Origin") != origin || got.Get("Vary") != "Origin" {
				t.Errorf("headers = %v", got)
			}
			if got.Get("Access-Control-Allow-Credentials") != "" {
				t.Error("the answer allows credentials")
			}
			if got.Get("Access-Control-Allow-Methods") != tc.methods {
				t.Errorf("methods = %q, want %q", got.Get("Access-Control-Allow-Methods"), tc.methods)
			}
			for _, from := range []string{"", "null", "https://evil.example", "http://ostendorf.example", origin + ".evil.example", "https://api.ostendorf.example"} {
				rec := corsRequest(h, tc.method, tc.path, from)
				if rec.Header().Get("Vary") != "Origin" {
					t.Errorf("origin %q: no Vary", from)
				}
				for name := range rec.Header() {
					if strings.HasPrefix(name, "Access-Control-") {
						t.Errorf("origin %q gets %s", from, name)
					}
				}
			}
		})
	}
}

func TestOwnHostHasNoAPIPrefix(t *testing.T) {
	t.Parallel()
	h := corsHandler(t, origin)
	if rec := corsRequest(h, http.MethodGet, "/api/v1/projects?lang=en", origin); rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}

func TestSharedHostSendsNoCORSHeader(t *testing.T) {
	t.Parallel()
	h := corsHandler(t, "")
	rec := corsRequest(h, http.MethodGet, "/api/v1/projects?lang=en", origin)
	if rec.Code != http.StatusOK || rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("GET = %d %v", rec.Code, rec.Header())
	}
	rec = corsRequest(h, http.MethodOptions, "/api/v1/contact-messages", origin)
	if rec.Code != http.StatusMethodNotAllowed || rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("OPTIONS = %d %v", rec.Code, rec.Header())
	}
}
