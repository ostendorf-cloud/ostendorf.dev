// SPDX-License-Identifier: Apache-2.0

package httpserver_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/clientip"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/httpserver"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/mail"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/pow"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/ratelimit"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

const origin = "https://ostendorf.example"

type fakeSender struct {
	mu   sync.Mutex
	sent []mail.Message
	err  error
}

func (f *fakeSender) Send(_ context.Context, m mail.Message) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return f.err
	}
	f.sent = append(f.sent, m)
	return nil
}

func (f *fakeSender) messages() []mail.Message {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]mail.Message(nil), f.sent...)
}

type clock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *clock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

type env struct {
	t      *testing.T
	h      http.Handler
	sender *fakeSender
	clock  *clock
	logs   *bytes.Buffer
	svc    *contact.Service
}

type envOptions struct {
	unconfigured bool
	submitBurst  int
	mailBurst    int
	proxies      string
	sendErr      error
}

func newEnv(t *testing.T, o envOptions) *env {
	t.Helper()
	clk := &clock{now: time.Unix(1_800_000_000, 0)}
	sender := &fakeSender{err: o.sendErr}
	logs := &bytes.Buffer{}
	logger := slog.New(httpserver.ContextHandler{Handler: slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})})

	if o.submitBurst == 0 {
		o.submitBurst = 100
	}
	if o.mailBurst == 0 {
		o.mailBurst = 100
	}
	limiter := func(burst int, per time.Duration, keys int) *ratelimit.Limiter {
		l := ratelimit.New(burst, per, keys)
		l.Now = clk.Now
		return l
	}
	proxies, err := clientip.ParseCIDRs(o.proxies)
	if err != nil {
		t.Fatal(err)
	}
	cfg := contact.Config{
		From: "ostendorf.dev <no-reply@example.org>", To: "owner@example.org", Origin: origin,
		ChallengeLimiter: limiter(100, time.Minute, 100),
		SubmitLimiter:    limiter(o.submitBurst, time.Hour, 100),
		MailLimiter:      limiter(o.mailBurst, time.Hour, 1),
		ClientIP:         clientip.NewResolver(proxies),
		Logger:           logger,
		Now:              clk.Now,
	}
	if !o.unconfigured {
		svc, err := pow.New(pow.Config{
			Audience: "ostendorf.example", Keys: [][]byte{bytes.Repeat([]byte("k"), 32)},
			MaxNumber: 300, Now: clk.Now,
		})
		if err != nil {
			t.Fatal(err)
		}
		cfg.PoW = svc
		cfg.Sender = sender
	}
	svc, err := contact.New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	h, err := httpserver.New(httpserver.Options{Contact: svc, Logger: logger, Metrics: httpserver.NewMetrics()})
	if err != nil {
		t.Fatal(err)
	}
	return &env{t: t, h: h, sender: sender, clock: clk, logs: logs, svc: svc}
}

type reqOpts struct {
	origin      string
	contentType string
	remote      string
	header      map[string]string
}

func (e *env) do(method, path string, body []byte, o reqOpts) *httptest.ResponseRecorder {
	e.t.Helper()
	r := httptest.NewRequestWithContext(context.Background(), method, path, bytes.NewReader(body))
	if o.origin == "" {
		o.origin = origin
	}
	if o.contentType == "" {
		o.contentType = "application/json"
	}
	r.Header.Set("Origin", o.origin)
	r.Header.Set("Content-Type", o.contentType)
	r.RemoteAddr = "203.0.113.9:4000"
	if o.remote != "" {
		r.RemoteAddr = o.remote
	}
	for k, v := range o.header {
		r.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, r)
	return rec
}

// proof fetches a challenge and solves it, then waits the minimum age.
func (e *env) proof() map[string]any {
	e.t.Helper()
	rec := e.do(http.MethodPost, "/v1/contact-challenges", nil, reqOpts{})
	if rec.Code != http.StatusCreated {
		e.t.Fatalf("challenge: %d %s", rec.Code, rec.Body)
	}
	var c gen.ContactChallenge
	if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
		e.t.Fatal(err)
	}
	for n := int64(0); n <= c.MaxNumber; n++ {
		if pow.Hash(c.Salt, n) == c.Challenge {
			e.clock.advance(4 * time.Second)
			return map[string]any{"algorithm": c.Algorithm, "challenge": c.Challenge, "number": n, "salt": c.Salt, "signature": c.Signature}
		}
	}
	e.t.Fatal("no solution")
	return nil
}

func message(proof map[string]any, mut func(map[string]any)) []byte {
	m := map[string]any{
		"name": "Ada Example", "email": "ada@example.org", "message": "Hello there", "consent": true,
		"language": "en",
	}
	if proof != nil {
		m["proof"] = proof
	}
	if mut != nil {
		mut(m)
	}
	raw, _ := json.Marshal(m)
	return raw
}

func (e *env) send(body []byte, o reqOpts) *httptest.ResponseRecorder {
	e.t.Helper()
	return e.do(http.MethodPost, "/v1/contact-messages", body, o)
}

func decodeProblem(t *testing.T, rec *httptest.ResponseRecorder) gen.Problem {
	t.Helper()
	if got := rec.Header().Get("Content-Type"); got != "application/problem+json" {
		t.Fatalf("content type = %q, body %s", got, rec.Body)
	}
	var p gen.Problem
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestSubmissionSendsOneMail(t *testing.T) {
	t.Parallel()
	for _, prefix := range []string{"", "/api"} {
		t.Run("prefix "+prefix, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t, envOptions{})
			rec := e.do(http.MethodPost, prefix+"/v1/contact-challenges", nil, reqOpts{})
			if rec.Code != http.StatusCreated {
				t.Fatalf("challenge: %d %s", rec.Code, rec.Body)
			}
			var c gen.ContactChallenge
			if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
				t.Fatal(err)
			}
			var proof map[string]any
			for n := int64(0); n <= c.MaxNumber; n++ {
				if pow.Hash(c.Salt, n) == c.Challenge {
					proof = map[string]any{"algorithm": c.Algorithm, "challenge": c.Challenge, "number": n, "salt": c.Salt, "signature": c.Signature}
				}
			}
			e.clock.advance(4 * time.Second)
			rec = e.do(http.MethodPost, prefix+"/v1/contact-messages", message(proof, func(m map[string]any) { m["language"] = "de" }), reqOpts{})
			if rec.Code != http.StatusCreated || !strings.Contains(rec.Body.String(), `"sent"`) {
				t.Fatalf("submit: %d %s", rec.Code, rec.Body)
			}
			sent := e.sender.messages()
			if len(sent) != 1 {
				t.Fatalf("mails = %d", len(sent))
			}
			m := sent[0]
			if m.From != "ostendorf.dev <no-reply@example.org>" || len(m.To) != 1 || m.To[0] != "owner@example.org" ||
				m.ReplyTo != "ada@example.org" || m.Subject != "Contact form ostendorf.dev" {
				t.Fatalf("envelope = %+v", m)
			}
			if !strings.Contains(m.Body, "Nachricht:\nHello there") || !strings.Contains(m.Body, "E-Mail: ada@example.org") ||
				!strings.Contains(m.Body, "Einwilligung: ja, empfangen 2027-01-") {
				t.Fatalf("body = %q", m.Body)
			}
			if strings.Contains(m.Body, "203.0.113.9") {
				t.Fatalf("the body holds the client address: %q", m.Body)
			}
		})
	}
}

func TestRefusals(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name   string
		opts   envOptions
		req    reqOpts
		body   func(e *env) []byte
		status int
		code   string
		fields map[string]string
	}{
		{name: "origin of another site", req: reqOpts{origin: "https://evil.example"}, status: 403, code: "origin_refused"},
		{name: "no origin", req: reqOpts{header: map[string]string{"Origin": ""}}, status: 403, code: "origin_refused"},
		{name: "wrong content type", req: reqOpts{contentType: "text/plain"}, status: 415, code: "unsupported_media_type"},
		{name: "no content type", req: reqOpts{contentType: "x/y"}, status: 415, code: "unsupported_media_type"},
		{name: "unknown field", body: func(e *env) []byte {
			return message(e.proof(), func(m map[string]any) { m["received"] = "2020-01-01T00:00:00Z" })
		}, status: 400, code: "invalid_request"},
		{name: "not json", body: func(*env) []byte { return []byte("{") }, status: 400, code: "invalid_request"},
		{name: "wrong type", body: func(*env) []byte { return []byte(`{"name": 5, "email": "a", "message": "b", "consent": true}`) }, status: 400, code: "invalid_request"},
		{name: "missing field", body: func(*env) []byte { return []byte(`{"name": "a"}`) }, status: 400, code: "invalid_request"},
		{name: "too large", body: func(*env) []byte {
			return message(nil, func(m map[string]any) { m["message"] = strings.Repeat("a", 33<<10) })
		}, status: 413, code: "too_large"},
		{name: "consent missing", body: func(e *env) []byte {
			return message(e.proof(), func(m map[string]any) { m["consent"] = false })
		}, status: 422, code: "validation_failed", fields: map[string]string{"consent": "consent_required"}},
		{name: "fields and consent", body: func(e *env) []byte {
			return message(e.proof(), func(m map[string]any) { m["consent"] = false; m["name"] = ""; m["email"] = "x" })
		}, status: 422, code: "validation_failed", fields: map[string]string{"consent": "consent_required", "name": "required", "email": "invalid"}},
		{name: "message too long", body: func(e *env) []byte {
			return message(e.proof(), func(m map[string]any) { m["message"] = strings.Repeat("a", 5001) })
		}, status: 422, code: "validation_failed", fields: map[string]string{"message": "too_long"}},
		{name: "no proof", body: func(*env) []byte { return message(nil, nil) }, status: 422, code: "pow_required"},
		{name: "wrong proof", body: func(e *env) []byte {
			p := e.proof()
			p["number"] = p["number"].(int64) + 1
			return message(p, nil)
		}, status: 422, code: "pow_invalid"},
		{name: "too fast", body: func(e *env) []byte {
			p := e.proof()
			e.clock.advance(-3500 * time.Millisecond)
			return message(p, nil)
		}, status: 422, code: "pow_too_fast"},
		{name: "expired", body: func(e *env) []byte {
			p := e.proof()
			e.clock.advance(11 * time.Minute)
			return message(p, nil)
		}, status: 422, code: "pow_expired"},
		{name: "mail server refuses", opts: envOptions{sendErr: errors.New("550 ada@example.org is a bad name")}, body: func(e *env) []byte {
			return message(e.proof(), nil)
		}, status: 502, code: "send_failed"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t, tc.opts)
			body := message(nil, nil)
			if tc.body != nil {
				body = tc.body(e)
			} else if tc.status != 403 && tc.status != 415 {
				body = message(e.proof(), nil)
			}
			if tc.req.header != nil {
				tc.req.origin = ""
			}
			rec := e.send(body, tc.req)
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.status, rec.Body)
			}
			p := decodeProblem(t, rec)
			if string(p.Code) != tc.code {
				t.Fatalf("code = %s, want %s", p.Code, tc.code)
			}
			if tc.fields != nil {
				got := map[string]string{}
				for k, v := range *p.Fields {
					got[k] = string(v)
				}
				if len(got) != len(tc.fields) {
					t.Fatalf("fields = %v, want %v", got, tc.fields)
				}
				for k, v := range tc.fields {
					if got[k] != v {
						t.Fatalf("fields = %v, want %v", got, tc.fields)
					}
				}
			}
			if n := len(e.sender.messages()); n != 0 {
				t.Fatalf("%d mails went out", n)
			}
			if strings.Contains(rec.Body.String(), "bad name") {
				t.Fatalf("the cause is in the response: %s", rec.Body)
			}
		})
	}
}

func TestOriginHeaderMissing(t *testing.T) {
	t.Parallel()
	e := newEnv(t, envOptions{})
	r := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/v1/contact-messages", strings.NewReader("{}"))
	r.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, r)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d", rec.Code)
	}
}

func TestReplayAndHoneypot(t *testing.T) {
	t.Parallel()
	e := newEnv(t, envOptions{})
	proof := e.proof()
	if rec := e.send(message(proof, nil), reqOpts{}); rec.Code != http.StatusCreated {
		t.Fatalf("first: %d %s", rec.Code, rec.Body)
	}
	rec := e.send(message(proof, nil), reqOpts{})
	if rec.Code != 422 || decodeProblem(t, rec).Code != gen.ProblemCodePowReplay {
		t.Fatalf("second: %d %s", rec.Code, rec.Body)
	}

	rec = e.send(message(nil, func(m map[string]any) { m["website"] = "http://spam.example" }), reqOpts{})
	if rec.Code != http.StatusCreated || !strings.Contains(rec.Body.String(), `"sent"`) {
		t.Fatalf("honeypot: %d %s", rec.Code, rec.Body)
	}
	if n := len(e.sender.messages()); n != 1 {
		t.Fatalf("mails = %d, want 1", n)
	}
}

func TestRateLimits(t *testing.T) {
	t.Parallel()
	t.Run("submissions of one client", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t, envOptions{submitBurst: 2})
		for range 2 {
			if rec := e.send(message(e.proof(), nil), reqOpts{}); rec.Code != http.StatusCreated {
				t.Fatalf("%d %s", rec.Code, rec.Body)
			}
		}
		rec := e.send(message(e.proof(), nil), reqOpts{})
		if rec.Code != http.StatusTooManyRequests || decodeProblem(t, rec).Code != gen.ProblemCodeRateLimited {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if n, err := strconv.Atoi(rec.Header().Get("Retry-After")); err != nil || n < 1 {
			t.Fatalf("Retry-After = %q", rec.Header().Get("Retry-After"))
		}
		// Another client is not limited.
		if rec := e.send(message(e.proof(), nil), reqOpts{remote: "198.51.100.1:1"}); rec.Code != http.StatusCreated {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	})
	t.Run("client behind a trusted proxy", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t, envOptions{submitBurst: 1, proxies: "10.0.0.0/8"})
		via := func(client string) reqOpts {
			return reqOpts{remote: "10.1.1.1:9", header: map[string]string{"X-Forwarded-For": client}}
		}
		if rec := e.send(message(e.proof(), nil), via("192.0.2.1")); rec.Code != http.StatusCreated {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if rec := e.send(message(e.proof(), nil), via("192.0.2.1")); rec.Code != http.StatusTooManyRequests {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if rec := e.send(message(e.proof(), nil), via("192.0.2.2")); rec.Code != http.StatusCreated {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	})
	t.Run("challenges", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t, envOptions{})
		var last *httptest.ResponseRecorder
		for range 101 {
			last = e.do(http.MethodPost, "/v1/contact-challenges", nil, reqOpts{})
		}
		if last.Code != http.StatusTooManyRequests || last.Header().Get("Retry-After") == "" {
			t.Fatalf("%d %s", last.Code, last.Body)
		}
	})
	t.Run("global mail ceiling", func(t *testing.T) {
		t.Parallel()
		e := newEnv(t, envOptions{mailBurst: 2})
		for i := range 2 {
			remote := "198.51.100." + strconv.Itoa(i+1) + ":1"
			if rec := e.send(message(e.proof(), nil), reqOpts{remote: remote}); rec.Code != http.StatusCreated {
				t.Fatalf("%d %s", rec.Code, rec.Body)
			}
		}
		rec := e.send(message(e.proof(), nil), reqOpts{remote: "198.51.100.9:1"})
		if rec.Code != http.StatusServiceUnavailable || decodeProblem(t, rec).Code != gen.ProblemCodeMailLimit {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if rec.Header().Get("Retry-After") == "" {
			t.Fatal("no Retry-After")
		}
		if n := len(e.sender.messages()); n != 2 {
			t.Fatalf("mails = %d", n)
		}
	})
}

func TestNotConfigured(t *testing.T) {
	t.Parallel()
	e := newEnv(t, envOptions{unconfigured: true})
	for _, path := range []string{"/v1/contact-challenges", "/v1/contact-messages", "/api/v1/contact-messages", "/site/api/v1/contact-messages"} {
		rec := e.do(http.MethodPost, path, []byte("{}"), reqOpts{})
		if rec.Code != http.StatusServiceUnavailable || decodeProblem(t, rec).Code != gen.ProblemCodeNotConfigured {
			t.Fatalf("%s: %d %s", path, rec.Code, rec.Body)
		}
	}
	for _, path := range []string{"/healthz", "/readyz", "/api/healthz"} {
		if rec := e.do(http.MethodGet, path, nil, reqOpts{}); rec.Code != http.StatusOK {
			t.Fatalf("%s: %d", path, rec.Code)
		}
	}
}

func TestNotConfiguredBySetting(t *testing.T) {
	t.Parallel()
	// Each missing part switches the form off and never crashes the start.
	l := func() *ratelimit.Limiter { return ratelimit.New(5, time.Minute, 10) }
	pw, err := pow.New(pow.Config{Audience: "a", Keys: [][]byte{bytes.Repeat([]byte("k"), 32)}})
	if err != nil {
		t.Fatal(err)
	}
	tests := map[string]contact.Config{
		"no key":    {Sender: &fakeSender{}, From: "a@example.org", To: "b@example.org"},
		"no sender": {PoW: pw, From: "a@example.org", To: "b@example.org"},
		"no to":     {PoW: pw, Sender: &fakeSender{}, From: "a@example.org"},
	}
	for name, cfg := range tests {
		cfg.Origin = origin
		cfg.ChallengeLimiter, cfg.SubmitLimiter, cfg.MailLimiter = l(), l(), l()
		svc, err := contact.New(cfg)
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if svc.Configured() {
			t.Errorf("%s: the form is configured", name)
		}
	}
}

func TestRequestID(t *testing.T) {
	t.Parallel()
	e := newEnv(t, envOptions{})
	rec := e.do(http.MethodGet, "/healthz", nil, reqOpts{})
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q", got)
	}
	if got := rec.Header().Get("X-Request-ID"); len(got) != 16 {
		t.Fatalf("X-Request-ID = %q", got)
	}
}

func TestLogsHoldNoVisitorData(t *testing.T) {
	t.Parallel()
	const (
		name    = "Zebulon Quux"
		address = "zebulon.quux@visitor.example"
		text    = "Unmistakable message text xylophone"
		client  = "203.0.113.77"
	)
	for _, tc := range []struct {
		name    string
		sendErr error
	}{
		{"sent", nil},
		{"send failed", errors.New("550 rejected " + address + " " + name)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			e := newEnv(t, envOptions{sendErr: tc.sendErr})
			proof := e.proof()
			body := message(proof, func(m map[string]any) {
				m["name"], m["email"], m["message"] = name, address, text
			})
			rec := e.send(body, reqOpts{remote: client + ":5555", header: map[string]string{"User-Agent": "SecretAgent/9"}})
			if rec.Code != http.StatusCreated && rec.Code != http.StatusBadGateway {
				t.Fatalf("%d %s", rec.Code, rec.Body)
			}
			// Also a refusal and a field error.
			e.send(message(nil, func(m map[string]any) { m["name"], m["email"] = name, "broken "+address }), reqOpts{remote: client + ":5555"})
			e.send(message(nil, func(m map[string]any) { m["name"], m["website"] = name, address }), reqOpts{remote: client + ":5555"})

			logs := e.logs.String()
			if !strings.Contains(logs, `"msg":"request"`) {
				t.Fatalf("no access log in:\n%s", logs)
			}
			for _, secret := range []string{name, "zebulon", "quux", address, text, client, "SecretAgent", "visitor.example", "xylophone"} {
				if strings.Contains(strings.ToLower(logs), strings.ToLower(secret)) {
					t.Fatalf("the log holds %q:\n%s", secret, logs)
				}
			}
			if tc.sendErr != nil && !strings.Contains(logs, "mail:") && !strings.Contains(logs, "send failed with") {
				t.Fatalf("the send failure is not logged:\n%s", logs)
			}
			for _, line := range strings.Split(strings.TrimSpace(logs), "\n") {
				var rec map[string]any
				if err := json.Unmarshal([]byte(line), &rec); err != nil {
					t.Fatalf("log line is not JSON: %q", line)
				}
			}
		})
	}
}

type panicSender struct{}

func (panicSender) Send(context.Context, mail.Message) error { panic("secret visitor text zebulon") }

func TestPanicIsRecoveredWithoutTheValue(t *testing.T) {
	t.Parallel()
	e := newEnv(t, envOptions{})
	svc, err := contact.New(contact.Config{
		PoW: mustPow(t, e.clock), Sender: panicSender{}, From: "a@example.org", To: "b@example.org", Origin: origin,
		ChallengeLimiter: ratelimit.New(5, time.Minute, 10), SubmitLimiter: ratelimit.New(5, time.Minute, 10),
		MailLimiter: ratelimit.New(5, time.Minute, 1), Now: e.clock.Now,
	})
	if err != nil {
		t.Fatal(err)
	}
	logs := &bytes.Buffer{}
	h, err := httpserver.New(httpserver.Options{Contact: svc, Logger: slog.New(slog.NewJSONHandler(logs, nil))})
	if err != nil {
		t.Fatal(err)
	}
	e.h = h
	rec := e.send(message(e.proof(), nil), reqOpts{})
	if rec.Code != http.StatusInternalServerError || decodeProblem(t, rec).Code != gen.ProblemCodeInternalError {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if strings.Contains(logs.String(), "zebulon") || !strings.Contains(logs.String(), "string") {
		t.Fatalf("log = %s", logs)
	}
}

func mustPow(t *testing.T, c *clock) *pow.Service {
	t.Helper()
	s, err := pow.New(pow.Config{Audience: "ostendorf.example", Keys: [][]byte{bytes.Repeat([]byte("k"), 32)}, MaxNumber: 300, Now: c.Now})
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestMetrics(t *testing.T) {
	t.Parallel()
	m := httpserver.NewMetrics()
	m.ChallengeIssued()
	m.Submission("sent")
	m.Submission("honeypot")
	m.MailSent(true)
	m.MailSent(false)
	m.Honeypot()
	m.CVDRefresh(true)
	m.CVDRefresh(false)
	m.CVDLastSuccess(time.Unix(1_700_000_000, 0))
	rec := httptest.NewRecorder()
	m.Handler().ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/metrics", nil))
	body, _ := io.ReadAll(rec.Body)
	for _, want := range []string{
		"ostendorf_dev_api_contact_challenges_issued_total 1",
		`ostendorf_dev_api_contact_submissions_total{result="honeypot"} 1`,
		`ostendorf_dev_api_contact_mails_total{result="failed"} 1`,
		"ostendorf_dev_api_contact_honeypot_hits_total 1",
		`ostendorf_dev_api_cvd_refreshes_total{result="ok"} 1`,
		`ostendorf_dev_api_cvd_refreshes_total{result="error"} 1`,
		"ostendorf_dev_api_cvd_last_success_timestamp_seconds 1.7e+09",
	} {
		if !strings.Contains(string(body), want) {
			t.Errorf("metrics lack %q in:\n%s", want, string(body))
		}
	}
}

type fakeData struct {
	projects map[string]sitedata.Resource
	cv       map[string]sitedata.Resource
}

func (f *fakeData) Projects(lang string) (sitedata.Resource, bool) {
	r, ok := f.projects[lang]
	return r, ok
}

func (f *fakeData) CV(lang string) (sitedata.Resource, bool) {
	r, ok := f.cv[lang]
	return r, ok
}

func TestSiteDataRoutes(t *testing.T) {
	t.Parallel()

	newHandler := func(t *testing.T, data httpserver.DataProvider) http.Handler {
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
		h, err := httpserver.New(httpserver.Options{Contact: svc, Data: data, Logger: slog.New(slog.DiscardHandler)})
		if err != nil {
			t.Fatal(err)
		}
		return h
	}

	t.Run("not configured", func(t *testing.T) {
		t.Parallel()
		h := newHandler(t, nil)
		for _, path := range []string{"/v1/projects?lang=en", "/api/v1/cv?lang=de"} {
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, path, nil))
			if rec.Code != http.StatusServiceUnavailable || decodeProblem(t, rec).Code != gen.ProblemCodeNotConfigured {
				t.Fatalf("%s: %d %s", path, rec.Code, rec.Body)
			}
		}
	})

	t.Run("before first refresh", func(t *testing.T) {
		t.Parallel()
		h := newHandler(t, &fakeData{})
		for _, path := range []string{"/v1/projects?lang=en", "/v1/cv?lang=de"} {
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, path, nil))
			if rec.Code != http.StatusServiceUnavailable || decodeProblem(t, rec).Code != gen.ProblemCodeDataUnavailable {
				t.Fatalf("%s: %d %s", path, rec.Code, rec.Body)
			}
		}
	})

	t.Run("get head etag 304 invalid lang and 405", func(t *testing.T) {
		t.Parallel()
		data := &fakeData{
			projects: map[string]sitedata.Resource{
				"en": {Body: []byte(`{"items":[],"refreshed_at":null}`), ETag: `"proj-en"`},
				"de": {Body: []byte(`{"items":[],"refreshed_at":null}`), ETag: `"proj-de"`},
			},
			cv: map[string]sitedata.Resource{
				"en": {Body: []byte(`{"experience":[],"education":[],"engagements":[],"skills":[]}`), ETag: `"cv-en"`},
				"de": {Body: []byte(`{"experience":[],"education":[],"engagements":[],"skills":[]}`), ETag: `"cv-de"`},
			},
		}
		h := newHandler(t, data)

		// GET 200
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/projects?lang=en", nil))
		if rec.Code != http.StatusOK || rec.Header().Get("ETag") != `"proj-en"` ||
			rec.Header().Get("Cache-Control") != "public, max-age=300" ||
			rec.Header().Get("Content-Type") != "application/json" ||
			rec.Body.String() != `{"items":[],"refreshed_at":null}` {
			t.Fatalf("GET = %d %v %s", rec.Code, rec.Header(), rec.Body)
		}

		// HEAD 200 with no body
		rec = httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodHead, "/v1/cv?lang=de", nil))
		if rec.Code != http.StatusOK || rec.Header().Get("ETag") != `"cv-de"` || rec.Body.Len() != 0 {
			t.Fatalf("HEAD = %d %v %q", rec.Code, rec.Header(), rec.Body.String())
		}

		// 304 on matching If-None-Match (exact, weak, and list)
		for _, inm := range []string{`"proj-en"`, `W/"proj-en"`, `"other", "proj-en"`, `*`} {
			req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/v1/projects?lang=en", nil)
			req.Header.Set("If-None-Match", inm)
			rec = httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != http.StatusNotModified || rec.Header().Get("ETag") != `"proj-en"` || rec.Body.Len() != 0 {
				t.Fatalf("If-None-Match %s: %d %v %q", inm, rec.Code, rec.Header(), rec.Body.String())
			}
		}

		// Wrong or missing lang -> 400 invalid_request
		for _, path := range []string{
			"/v1/projects",
			"/v1/projects?lang=fr",
			"/v1/projects?lang=en&lang=de",
			"/v1/projects?lang=en&extra=1",
			"/v1/cv?lang=",
		} {
			rec = httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, path, nil))
			if rec.Code != http.StatusBadRequest || decodeProblem(t, rec).Code != gen.ProblemCodeInvalidRequest {
				t.Fatalf("%s: %d %s", path, rec.Code, rec.Body)
			}
		}

		// POST -> 405
		for _, path := range []string{"/v1/projects?lang=en", "/v1/cv?lang=en"} {
			rec = httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodPost, path, nil))
			if rec.Code != http.StatusMethodNotAllowed {
				t.Fatalf("POST %s: %d", path, rec.Code)
			}
		}
	})
}
