package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/api"
	"github.com/ostendorf-cloud/govue/contact"
	"github.com/ostendorf-cloud/govue/mail"
	"github.com/ostendorf-cloud/govue/metrics"
	"github.com/ostendorf-cloud/govue/pow"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

// testChallengeKey is a 32 byte hex fixture, not a key of any deployment.
const testChallengeKey = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

// testPreviousKey is a second 32 byte hex fixture.
const testPreviousKey = "ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100"

// fakeSender is the contact form's mail.Sender in these tests. It opens no
// connection and keeps every message in memory. A non nil err fails the send.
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

// testClock is a clock a test moves past the proof of work's minimum age
// instead of sleeping. govue reads it from several goroutines.
type testClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *testClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// contactConfig loads the API's configuration from env, the way main does.
func contactConfig(t *testing.T, env map[string]string) apiconfig.Config {
	t.Helper()
	cfg, err := loadEnv(env)
	if err != nil {
		t.Fatalf("apiconfig.Load() error = %v, want nil", err)
	}
	return cfg
}

// contactApp builds the API with a challenge key, the fake sender and the
// test clock, plus whatever env a test adds.
func contactApp(t *testing.T, env map[string]string) (*app, *fakeSender, *testClock) {
	t.Helper()
	merged := map[string]string{"CHALLENGE_KEY": testChallengeKey}
	for k, v := range env {
		merged[k] = v
	}
	sender := &fakeSender{}
	clock := &testClock{now: time.Now()}
	a, _ := newTestAppWithDocs(t, contactConfig(t, merged), &fakeDocs{err: errNoCopy},
		withMailSender(sender), withClock(clock.Now))
	return a, sender, clock
}

// errorCode reads the code of the JSON error shape.
func errorCode(t *testing.T, body []byte) string {
	t.Helper()
	var e struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &e); err != nil {
		t.Fatalf("body %q is not the JSON error shape: %v", body, err)
	}
	return e.Error.Code
}

// fetchChallenge asks for a challenge through the public handler and solves
// it the way the browser worker does.
func fetchChallenge(t *testing.T, a *app, remoteAddr string) (pow.Solution, *httptest.ResponseRecorder) {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, contactChallengePath, nil)
	req.RemoteAddr = remoteAddr
	rec := httptest.NewRecorder()
	a.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("challenge status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var c pow.Challenge
	if err := json.Unmarshal(rec.Body.Bytes(), &c); err != nil {
		t.Fatalf("decode challenge: %v", err)
	}
	for n := int64(0); n <= c.MaxNumber; n++ {
		if pow.Hash(c.Salt, n) == c.Challenge {
			return pow.Solution{Algorithm: c.Algorithm, Challenge: c.Challenge, Number: n, Salt: c.Salt, Signature: c.Signature}, rec
		}
	}
	t.Fatal("no number solves the challenge")
	return pow.Solution{}, nil
}

// submission is the body GovueContactForm posts with requireConsent: the
// consent box ticked.
func submission(t *testing.T, sol *pow.Solution) string {
	t.Helper()
	return submissionWith(t, sol, map[string]any{"consent": true})
}

// submissionWith is submission with fields replaced, or removed when the
// value is nil.
func submissionWith(t *testing.T, sol *pow.Solution, fields map[string]any) string {
	t.Helper()
	body := map[string]any{
		"name":    "Erika Mustermann",
		"email":   "erika@example.test",
		"message": "Hello,\nI need a developer.",
		"website": "",
	}
	for k, v := range fields {
		if v == nil {
			delete(body, k)
			continue
		}
		body[k] = v
	}
	if sol != nil {
		body["pow"] = sol
	}
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// postContact posts body as a same origin browser request, changed by mod.
func postContact(t *testing.T, a *app, remoteAddr, body string, mod func(*http.Request)) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, contactPath, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	req.RemoteAddr = remoteAddr
	if mod != nil {
		mod(req)
	}
	rec := httptest.NewRecorder()
	a.handler.ServeHTTP(rec, req)
	return rec
}

func TestContactSendsOneMailThroughTheRealChain(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	const addr = "198.51.100.10:1234"

	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)
	rec := postContact(t, a, addr, submissionWith(t, &sol, map[string]any{"consent": true, "language": "en"}), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("submit status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}

	sent := sender.messages()
	if len(sent) != 1 {
		t.Fatalf("sent %d mails, want 1", len(sent))
	}
	m := sent[0]
	if m.From != `"ostendorf.dev" <no-reply@ostendorf.cloud>` {
		t.Errorf("From = %q, want the site's CONTACT_FROM default", m.From)
	}
	if len(m.To) != 1 || m.To[0] != "<"+testContactTo+">" {
		t.Errorf("To = %q, want the configured CONTACT_TO", m.To)
	}
	if m.ReplyTo != "erika@example.test" {
		t.Errorf("ReplyTo = %q, want the visitor's address", m.ReplyTo)
	}
	for _, want := range []string{"Erika Mustermann", "erika@example.test", "I need a developer."} {
		if !strings.Contains(m.Body, want) {
			t.Errorf("Body = %q, want it to contain %q", m.Body, want)
		}
	}
}

func TestContactRequiresTheConsentBox(t *testing.T) {
	t.Parallel()

	for name, consent := range map[string]any{"missing": nil, "unticked": false} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()

			a, sender, clock := contactApp(t, nil)
			const addr = "198.51.100.11:1234"
			sol, _ := fetchChallenge(t, a, addr)
			clock.Advance(5 * time.Second)

			rec := postContact(t, a, addr, submissionWith(t, &sol, map[string]any{"consent": consent}), nil)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusBadRequest, rec.Body)
			}
			if !strings.Contains(rec.Body.String(), `"consent":"required"`) {
				t.Errorf("body = %s, want the consent field error", rec.Body)
			}
			if n := len(sender.messages()); n != 0 {
				t.Errorf("sent %d mails, want none", n)
			}
		})
	}
}

// TestContactRefusals runs one refusal per case through the real chain and
// asserts the status and the code, and that nothing is sent.
func TestContactRefusals(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		// prepare may return another body, and moves the clock.
		body       func(t *testing.T, sol pow.Solution) string
		mod        func(*http.Request)
		advance    time.Duration
		wantStatus int
		wantCode   string
	}{
		{
			name:    "cross origin",
			body:    func(t *testing.T, sol pow.Solution) string { return submission(t, &sol) },
			advance: 5 * time.Second,
			mod: func(r *http.Request) {
				r.Header.Set("Sec-Fetch-Site", "cross-site")
				r.Header.Set("Origin", "https://evil.example")
			},
			wantStatus: http.StatusForbidden,
			wantCode:   contact.CodeCrossOrigin,
		},
		{
			name:       "no solution",
			body:       func(t *testing.T, _ pow.Solution) string { return submission(t, nil) },
			advance:    5 * time.Second,
			wantStatus: http.StatusBadRequest,
			wantCode:   contact.CodePowRequired,
		},
		{
			name:       "solved too fast",
			body:       func(t *testing.T, sol pow.Solution) string { return submission(t, &sol) },
			advance:    0,
			wantStatus: http.StatusBadRequest,
			wantCode:   contact.CodePowTooFast,
		},
		{
			name:       "expired",
			body:       func(t *testing.T, sol pow.Solution) string { return submission(t, &sol) },
			advance:    pow.DefaultTTL + time.Minute,
			wantStatus: http.StatusBadRequest,
			wantCode:   contact.CodePowExpired,
		},
		{
			name: "forged signature",
			body: func(t *testing.T, sol pow.Solution) string {
				sol.Signature = strings.Repeat("0", len(sol.Signature))
				return submission(t, &sol)
			},
			advance:    5 * time.Second,
			wantStatus: http.StatusBadRequest,
			wantCode:   contact.CodePowInvalid,
		},
		{
			name:       "wrong content type",
			body:       func(t *testing.T, sol pow.Solution) string { return submission(t, &sol) },
			advance:    5 * time.Second,
			mod:        func(r *http.Request) { r.Header.Set("Content-Type", "text/plain") },
			wantStatus: http.StatusUnsupportedMediaType,
			wantCode:   api.CodeUnsupportedMediaType,
		},
		{
			// govue's api.DecodeLimit lets a missing header pass, the contact
			// handler does not.
			name:       "missing content type",
			body:       func(t *testing.T, sol pow.Solution) string { return submission(t, &sol) },
			advance:    5 * time.Second,
			mod:        func(r *http.Request) { r.Header.Del("Content-Type") },
			wantStatus: http.StatusUnsupportedMediaType,
			wantCode:   api.CodeUnsupportedMediaType,
		},
		{
			name: "oversized body",
			body: func(t *testing.T, sol pow.Solution) string {
				return submissionWith(t, &sol, map[string]any{
					"consent": true,
					"message": strings.Repeat("a", int(contact.DefaultMaxBodyBytes)+1),
				})
			},
			advance:    5 * time.Second,
			wantStatus: http.StatusRequestEntityTooLarge,
			wantCode:   api.CodeRequestTooLarge,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			a, sender, clock := contactApp(t, nil)
			const addr = "198.51.100.30:1234"
			sol, _ := fetchChallenge(t, a, addr)
			clock.Advance(tc.advance)

			rec := postContact(t, a, addr, tc.body(t, sol), tc.mod)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d, body = %s", rec.Code, tc.wantStatus, rec.Body)
			}
			if tc.wantCode != "" {
				if code := errorCode(t, rec.Body.Bytes()); code != tc.wantCode {
					t.Errorf("code = %q, want %q", code, tc.wantCode)
				}
			}
			if n := len(sender.messages()); n != 0 {
				t.Errorf("sent %d mails, want none", n)
			}
		})
	}
}

// TestContactFieldErrorsCarryTheFieldCodes proves a refused field reaches the
// answer as its own code, the one GovueContactForm maps to a message, and
// that no mail goes out.
func TestContactFieldErrorsCarryTheFieldCodes(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	const addr = "198.51.100.32:1234"
	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)

	rec := postContact(t, a, addr, submissionWith(t, &sol, map[string]any{
		"consent": true,
		"name":    "",
		"email":   "not-an-address",
		"message": nil,
	}), nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusBadRequest, rec.Body)
	}
	var got struct {
		Error struct {
			Code    string            `json:"code"`
			Details map[string]string `json:"details"`
		} `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("body %q is not the JSON error shape: %v", rec.Body, err)
	}
	if got.Error.Code != api.CodeInvalidArgument {
		t.Errorf("code = %q, want %q", got.Error.Code, api.CodeInvalidArgument)
	}
	want := map[string]string{
		contact.FieldName:    contact.CodeRequired,
		contact.FieldEmail:   contact.CodeInvalid,
		contact.FieldMessage: contact.CodeRequired,
	}
	if !maps.Equal(got.Error.Details, want) {
		t.Errorf("details = %v, want %v", got.Error.Details, want)
	}
	if n := len(sender.messages()); n != 0 {
		t.Errorf("sent %d mails, want none", n)
	}
}

// TestContactHoneypotAnswersOKAndSendsNoMail proves a filled honeypot looks
// like a success to the sender and sends nothing, even with a valid solution.
func TestContactHoneypotAnswersOKAndSendsNoMail(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	const addr = "198.51.100.33:1234"
	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)

	rec := postContact(t, a, addr, submissionWith(t, &sol, map[string]any{"consent": true, "website": "https://spam.example"}), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var got struct {
		OK bool `json:"ok"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || !got.OK {
		t.Errorf("body = %s, want {\"ok\":true}", rec.Body)
	}
	if n := len(sender.messages()); n != 0 {
		t.Errorf("sent %d mails, want none", n)
	}
}

func TestContactRefusesAReplayedSolution(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	const addr = "198.51.100.31:1234"
	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)

	if rec := postContact(t, a, addr, submission(t, &sol), nil); rec.Code != http.StatusOK {
		t.Fatalf("first status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	rec := postContact(t, a, addr, submission(t, &sol), nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("replay status = %d, want %d, body = %s", rec.Code, http.StatusBadRequest, rec.Body)
	}
	if code := errorCode(t, rec.Body.Bytes()); code != contact.CodePowReplay {
		t.Errorf("code = %q, want %q", code, contact.CodePowReplay)
	}
	if n := len(sender.messages()); n != 1 {
		t.Errorf("sent %d mails, want 1", n)
	}
}

// TestContactTrustsTheSiteURLOrigin proves the origin SITE_URL names is
// trusted even when the Host header differs, as behind a proxy that rewrites
// it.
func TestContactTrustsTheSiteURLOrigin(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	const addr = "198.51.100.12:1234"
	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)

	rec := postContact(t, a, addr, submission(t, &sol), func(r *http.Request) {
		r.Header.Del("Sec-Fetch-Site")
		r.Host = "api.internal:8080"
		r.Header.Set("Origin", "https://ostendorf.dev")
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if n := len(sender.messages()); n != 1 {
		t.Errorf("sent %d mails, want 1", n)
	}
}

func TestContactSetsNoCookie(t *testing.T) {
	t.Parallel()

	a, _, clock := contactApp(t, nil)
	const addr = "198.51.100.13:1234"

	sol, challenge := fetchChallenge(t, a, addr)
	if got := challenge.Header().Values("Set-Cookie"); len(got) != 0 {
		t.Errorf("challenge Set-Cookie = %q, want none", got)
	}
	clock.Advance(5 * time.Second)
	rec := postContact(t, a, addr, submission(t, &sol), nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("submit status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if got := rec.Header().Values("Set-Cookie"); len(got) != 0 {
		t.Errorf("submit Set-Cookie = %q, want none", got)
	}
}

// TestContactNotConfigured proves the API starts without a challenge key or
// without SMTP_HOST, stays ready, and answers the submission 503
// not_configured. The challenge route needs only the key.
func TestContactNotConfigured(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name          string
		env           map[string]string
		wantChallenge int
	}{
		{name: "no key and no host", wantChallenge: http.StatusServiceUnavailable},
		{name: "key without host", env: map[string]string{"CHALLENGE_KEY": testChallengeKey}, wantChallenge: http.StatusOK},
		{name: "host without key", env: map[string]string{"SMTP_HOST": "mail.example.test"}, wantChallenge: http.StatusServiceUnavailable},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			a, _ := newTestApp(t, contactConfig(t, tc.env))

			if rec := get(t, a.metrics, http.MethodGet, "/readyz"); rec.Code != http.StatusOK {
				t.Errorf("GET /readyz = %d, want 200", rec.Code)
			}
			challenge := get(t, a.handler, http.MethodGet, contactChallengePath)
			if challenge.Code != tc.wantChallenge {
				t.Fatalf("challenge status = %d, want %d, body = %s", challenge.Code, tc.wantChallenge, challenge.Body)
			}
			if tc.wantChallenge == http.StatusServiceUnavailable {
				if code := errorCode(t, challenge.Body.Bytes()); code != contact.CodeNotConfigured {
					t.Errorf("challenge code = %q, want %q", code, contact.CodeNotConfigured)
				}
			}
			post := postContact(t, a, "198.51.100.14:1234", submission(t, nil), nil)
			if post.Code != http.StatusServiceUnavailable {
				t.Fatalf("submit status = %d, want %d, body = %s", post.Code, http.StatusServiceUnavailable, post.Body)
			}
			if code := errorCode(t, post.Body.Bytes()); code != contact.CodeNotConfigured {
				t.Errorf("submit code = %q, want %q", code, contact.CodeNotConfigured)
			}
		})
	}
}

// TestContactLogsOnceWhenNotConfigured proves the missing key or host shows
// in the startup log, so an operator sees why the routes answer 503.
func TestContactLogsOnceWhenNotConfigured(t *testing.T) {
	t.Parallel()

	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, nil))
	if _, err := newApp(withContactDefaults(t, contactConfig(t, nil)), logger, &fakeDocs{err: errNoCopy}); err != nil {
		t.Fatalf("newApp() error = %v, want nil", err)
	}
	if n := strings.Count(logs.String(), "not configured"); n != 1 {
		t.Errorf("logged %d not configured lines, want 1:\n%s", n, logs.String())
	}
}

func TestContactSMTPHostAndKeyConfigureTheForm(t *testing.T) {
	t.Parallel()

	a, _ := newTestApp(t, contactConfig(t, map[string]string{
		"CHALLENGE_KEY": testChallengeKey,
		"SMTP_HOST":     "mail.example.test",
	}))
	rec := get(t, a.handler, http.MethodGet, contactChallengePath)
	if rec.Code != http.StatusOK {
		t.Fatalf("challenge status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	// The SMTP sender is wrapped too: its three series exist at zero.
	for _, result := range []string{metrics.MailOK, metrics.MailError, metrics.MailRefused} {
		if got := mailCount(t, a, result); got != "0" {
			t.Errorf("mail_messages_total{result=%q} = %q, want 0", result, got)
		}
	}
}

func TestContactRejectsAConfigWithoutContactSettings(t *testing.T) {
	t.Parallel()

	_, err := newApp(apiconfig.Config{}, slog.New(slog.NewTextHandler(&bytes.Buffer{}, nil)), &fakeDocs{err: errNoCopy})
	if !errors.Is(err, errContactSettings) {
		t.Errorf("newApp() error = %v, want errContactSettings", err)
	}
}

// TestContactClientLimitAnswers429WithRetryAfter proves CONTACT_RATE_LIMIT_*
// reaches the per client limiter of the submission.
func TestContactClientLimitAnswers429WithRetryAfter(t *testing.T) {
	t.Parallel()

	a, sender, _ := contactApp(t, map[string]string{
		"CONTACT_RATE_LIMIT_BURST": "1",
		"CONTACT_RATE_LIMIT_PER":   "1h",
	})
	const addr = "198.51.100.16:1234"

	// Without a solution the first submission is refused after the client
	// limit, so it spends the one token.
	if rec := postContact(t, a, addr, submission(t, nil), nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("first status = %d, want %d, body = %s", rec.Code, http.StatusBadRequest, rec.Body)
	}
	rec := postContact(t, a, addr, submission(t, nil), nil)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second status = %d, want %d, body = %s", rec.Code, http.StatusTooManyRequests, rec.Body)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 carries no Retry-After")
	}
	if n := len(sender.messages()); n != 0 {
		t.Errorf("sent %d mails, want none", n)
	}
}

// TestContactChallengeLimitAnswers429WithRetryAfter proves
// CHALLENGE_RATE_LIMIT_* reaches the challenge limiter.
func TestContactChallengeLimitAnswers429WithRetryAfter(t *testing.T) {
	t.Parallel()

	a, _, _ := contactApp(t, map[string]string{
		"CHALLENGE_RATE_LIMIT_BURST": "1",
		"CHALLENGE_RATE_LIMIT_PER":   "1h",
	})
	const addr = "198.51.100.17:1234"

	fetchChallenge(t, a, addr)
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, contactChallengePath, nil)
	req.RemoteAddr = addr
	rec := httptest.NewRecorder()
	a.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second challenge status = %d, want %d, body = %s", rec.Code, http.StatusTooManyRequests, rec.Body)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 carries no Retry-After")
	}
}

// TestContactGeneralRateLimitAppliesInFront proves the general per client
// limit (RATE_LIMIT_*) sits in front of the contact routes.
func TestContactGeneralRateLimitAppliesInFront(t *testing.T) {
	t.Parallel()

	a, _, _ := contactApp(t, map[string]string{
		"RATE_LIMIT_BURST": "1",
		"RATE_LIMIT_PER":   "1h",
	})
	const addr = "198.51.100.18:1234"

	fetchChallenge(t, a, addr)
	rec := postContact(t, a, addr, submission(t, nil), nil)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusTooManyRequests, rec.Body)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 carries no Retry-After")
	}
}

// TestContactMailCeiling proves MAIL_RATE_LIMIT_* reaches the global mail
// ceiling: with a ceiling of one, a second valid submission from another
// address is refused with 503 mail_limit, and only the first mail is sent.
func TestContactMailCeiling(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, map[string]string{
		"MAIL_RATE_LIMIT_BURST": "1",
		"MAIL_RATE_LIMIT_PER":   "1h",
	})

	first, _ := fetchChallenge(t, a, "198.51.100.19:1234")
	second, _ := fetchChallenge(t, a, "198.51.100.20:1234")
	clock.Advance(5 * time.Second)
	if rec := postContact(t, a, "198.51.100.19:1234", submission(t, &first), nil); rec.Code != http.StatusOK {
		t.Fatalf("first status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	rec := postContact(t, a, "198.51.100.20:1234", submission(t, &second), nil)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("second status = %d, want %d, body = %s", rec.Code, http.StatusServiceUnavailable, rec.Body)
	}
	if code := errorCode(t, rec.Body.Bytes()); code != contact.CodeMailLimit {
		t.Errorf("code = %q, want %q", code, contact.CodeMailLimit)
	}
	if n := len(sender.messages()); n != 1 {
		t.Errorf("sent %d mails, want 1", n)
	}
}

func TestContactFailedDeliveryAnswersSendFailed(t *testing.T) {
	t.Parallel()

	a, sender, clock := contactApp(t, nil)
	sender.err = errors.New("connection refused")
	const addr = "198.51.100.24:1234"
	sol, _ := fetchChallenge(t, a, addr)
	clock.Advance(5 * time.Second)

	rec := postContact(t, a, addr, submission(t, &sol), nil)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusServiceUnavailable, rec.Body)
	}
	if code := errorCode(t, rec.Body.Bytes()); code != contact.CodeSendFailed {
		t.Errorf("code = %q, want %q", code, contact.CodeSendFailed)
	}
	if strings.Contains(rec.Body.String(), "connection refused") {
		t.Errorf("body = %s, want the send error kept out of the answer", rec.Body)
	}
}

// mailCount scrapes the metrics listener and returns the value of one
// mail_messages_total series, or "" when the series is absent.
func mailCount(t *testing.T, a *app, result string) string {
	t.Helper()
	rec := get(t, a.metrics, http.MethodGet, "/metrics")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /metrics = %d, want 200", rec.Code)
	}
	prefix := `mail_messages_total{result="` + result + `"} `
	for line := range strings.Lines(rec.Body.String()) {
		if value, ok := strings.CutPrefix(line, prefix); ok {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

// TestContactCountsEveryMailByResult proves the metric through the real
// chain: each send moves exactly its own series, and nothing else.
func TestContactCountsEveryMailByResult(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name       string
		sendErr    error
		wantResult string
		wantStatus int
	}{
		{name: "accepted", wantResult: metrics.MailOK, wantStatus: http.StatusOK},
		{name: "server failure", sendErr: errors.New("connection refused"), wantResult: metrics.MailError, wantStatus: http.StatusServiceUnavailable},
		{name: "refused by the builder", sendErr: fmt.Errorf("subject: %w", mail.ErrInvalid), wantResult: metrics.MailRefused, wantStatus: http.StatusServiceUnavailable},
	}
	for i, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			a, sender, clock := contactApp(t, nil)
			sender.err = tc.sendErr
			addr := fmt.Sprintf("198.51.100.%d:1234", 100+i)

			// A fresh app has a fresh registry: all three series start at 0.
			for _, result := range []string{metrics.MailOK, metrics.MailError, metrics.MailRefused} {
				if got := mailCount(t, a, result); got != "0" {
					t.Fatalf("before the send: mail_messages_total{result=%q} = %q, want 0", result, got)
				}
			}

			sol, _ := fetchChallenge(t, a, addr)
			clock.Advance(5 * time.Second)
			rec := postContact(t, a, addr, submission(t, &sol), nil)
			if rec.Code != tc.wantStatus {
				t.Fatalf("submit status = %d, want %d, body = %s", rec.Code, tc.wantStatus, rec.Body)
			}

			for _, result := range []string{metrics.MailOK, metrics.MailError, metrics.MailRefused} {
				want := "0"
				if result == tc.wantResult {
					want = "1"
				}
				if got := mailCount(t, a, result); got != want {
					t.Errorf("mail_messages_total{result=%q} = %q, want %q", result, got, want)
				}
			}
		})
	}
}

// TestContactWithoutASenderRegistersNoMailMetric proves a missing mail server
// stays visible to govue: the sender is not wrapped, so the routes answer 503
// not_configured and no mail series exists.
func TestContactWithoutASenderRegistersNoMailMetric(t *testing.T) {
	t.Parallel()

	a, _ := newTestApp(t, contactConfig(t, map[string]string{"CHALLENGE_KEY": testChallengeKey}))

	post := postContact(t, a, "198.51.100.30:1234", submission(t, nil), nil)
	if code := errorCode(t, post.Body.Bytes()); code != contact.CodeNotConfigured {
		t.Errorf("submit code = %q, want %q", code, contact.CodeNotConfigured)
	}
	if got := mailCount(t, a, metrics.MailOK); got != "" {
		t.Errorf("mail_messages_total{result=%q} = %q, want no series", metrics.MailOK, got)
	}
}

// TestContactAcceptsASolutionSignedWithThePreviousKey proves the rotation:
// a challenge issued under the old key verifies after CHALLENGE_KEY moved on
// while CHALLENGE_KEY_PREVIOUS names the old one, and is refused without it.
func TestContactAcceptsASolutionSignedWithThePreviousKey(t *testing.T) {
	t.Parallel()

	old, _, clock := contactApp(t, map[string]string{"CHALLENGE_KEY": testPreviousKey})
	const addr = "198.51.100.21:1234"
	sol, _ := fetchChallenge(t, old, addr)
	sol2, _ := fetchChallenge(t, old, "198.51.100.22:1234")

	build := func(env map[string]string) (*app, *fakeSender) {
		sender := &fakeSender{}
		a, _ := newTestAppWithDocs(t, contactConfig(t, env), &fakeDocs{err: errNoCopy},
			withMailSender(sender), withClock(clock.Now))
		return a, sender
	}
	rotated, sender := build(map[string]string{
		"CHALLENGE_KEY":          testChallengeKey,
		"CHALLENGE_KEY_PREVIOUS": testPreviousKey,
	})
	dropped, _ := build(map[string]string{"CHALLENGE_KEY": testChallengeKey})

	clock.Advance(5 * time.Second)
	if rec := postContact(t, rotated, addr, submission(t, &sol), nil); rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d, body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if n := len(sender.messages()); n != 1 {
		t.Errorf("sent %d mails, want 1", n)
	}
	rec := postContact(t, dropped, "198.51.100.22:1234", submission(t, &sol2), nil)
	if code := errorCode(t, rec.Body.Bytes()); code != contact.CodePowInvalid {
		t.Errorf("code without the previous key = %q, want %q", code, contact.CodePowInvalid)
	}
}

// TestContactChallengeAudienceIsTheSiteHost proves the challenge is bound to
// the host of SITE_URL: a solution of a site with another SITE_URL, signed
// with the same key, is refused.
func TestContactChallengeAudienceIsTheSiteHost(t *testing.T) {
	t.Parallel()

	other, _, clock := contactApp(t, map[string]string{"SITE_URL": "https://other.example"})
	const addr = "198.51.100.23:1234"
	sol, _ := fetchChallenge(t, other, addr)

	sender := &fakeSender{}
	a, _ := newTestAppWithDocs(t, contactConfig(t, map[string]string{"CHALLENGE_KEY": testChallengeKey}),
		&fakeDocs{err: errNoCopy}, withMailSender(sender), withClock(clock.Now))
	clock.Advance(5 * time.Second)

	rec := postContact(t, a, addr, submission(t, &sol), nil)
	if code := errorCode(t, rec.Body.Bytes()); code != contact.CodePowInvalid {
		t.Errorf("code = %q, want %q", code, contact.CodePowInvalid)
	}
	if n := len(sender.messages()); n != 0 {
		t.Errorf("sent %d mails, want none", n)
	}
}
