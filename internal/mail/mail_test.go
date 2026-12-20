// SPDX-License-Identifier: Apache-2.0

package mail

import (
	"context"
	"errors"
	"io"
	"mime/quotedprintable"
	"net/mail"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/secret"
)

func message() Message {
	return Message{
		From:    "ostendorf.dev <no-reply@example.org>",
		To:      []string{"owner@example.org"},
		ReplyTo: "visitor@example.net",
		Subject: "Contact form ostendorf.dev",
		Body:    "Name: Ada Müller\nEmail: visitor@example.net\n\nMessage:\nHallo, schöne Grüße\n",
	}
}

func parse(t *testing.T, data string) (*mail.Message, string) {
	t.Helper()
	m, err := mail.ReadMessage(strings.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	body, err := io.ReadAll(quotedprintable.NewReader(m.Body))
	if err != nil {
		t.Fatal(err)
	}
	return m, string(body)
}

func sender(t *testing.T, srv *fakeServer, mut func(*Config)) *SMTP {
	t.Helper()
	cfg := Config{Host: "localhost", Port: srv.port(), Security: StartTLS, RootCAs: srv.pool, Timeout: 2 * time.Second}
	if mut != nil {
		mut(&cfg)
	}
	s, err := NewSMTP(cfg)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestSendStartTLS(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{startTLS: true, auth: true})
	s := sender(t, srv, func(c *Config) {
		c.Username = "user"
		c.Password = secret.New("pw")
	})
	if err := s.Send(context.Background(), message()); err != nil {
		t.Fatal(err)
	}
	got := srv.got()
	if len(got) != 1 {
		t.Fatalf("sessions = %d", len(got))
	}
	sess := got[0]
	if !sess.tls || sess.auth != "|user|pw" {
		t.Fatalf("tls = %v, auth = %q", sess.tls, sess.auth)
	}
	if !strings.Contains(sess.from, "no-reply@example.org") || len(sess.rcpts) != 1 || !strings.Contains(sess.rcpts[0], "owner@example.org") {
		t.Fatalf("envelope = %q %q", sess.from, sess.rcpts)
	}
	m, body := parse(t, strings.ReplaceAll(sess.data, "\r\n..", "\r\n."))
	checks := map[string]string{
		"From":     "\"ostendorf.dev\" <no-reply@example.org>",
		"To":       "<owner@example.org>",
		"Reply-To": "<visitor@example.net>",
		"Subject":  "Contact form ostendorf.dev",
	}
	for name, want := range checks {
		if got := m.Header.Get(name); got != want {
			t.Errorf("%s = %q, want %q", name, got, want)
		}
	}
	if m.Header.Get("Content-Type") != "text/plain; charset=utf-8" {
		t.Errorf("content type = %q", m.Header.Get("Content-Type"))
	}
	if want := strings.ReplaceAll(message().Body, "\n", "\r\n"); strings.TrimRight(body, "\r\n") != strings.TrimRight(want, "\r\n") {
		t.Errorf("body = %q", body)
	}
}

func TestSendImplicitTLS(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{implicit: true})
	s := sender(t, srv, func(c *Config) { c.Security = ImplicitTLS })
	if err := s.Send(context.Background(), message()); err != nil {
		t.Fatal(err)
	}
	if got := srv.got(); len(got) != 1 || !got[0].tls {
		t.Fatalf("sessions = %+v", got)
	}
}

func TestPlainTextIsRefused(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{})
	err := sender(t, srv, nil).Send(context.Background(), message())
	if !errors.Is(err, ErrNoStartTLS) {
		t.Fatalf("Send = %v, want %v", err, ErrNoStartTLS)
	}
	if got := srv.got(); len(got) != 0 {
		t.Fatalf("a mail went out in plain text: %+v", got)
	}
}

func TestPlainTextWhenAllowed(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{})
	s := sender(t, srv, func(c *Config) { c.AllowPlain = true })
	if err := s.Send(context.Background(), message()); err != nil {
		t.Fatal(err)
	}
	if got := srv.got(); len(got) != 1 || got[0].tls {
		t.Fatalf("sessions = %+v", got)
	}
}

func TestLoginNeedsTLS(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{auth: true})
	s := sender(t, srv, func(c *Config) {
		c.AllowPlain = false
		c.Username = "user"
		c.Password = secret.New("pw")
	})
	if err := s.Send(context.Background(), message()); err == nil {
		t.Fatal("Send worked without TLS")
	}
	if got := srv.got(); len(got) != 0 {
		t.Fatalf("sessions = %+v", got)
	}
}

func TestTimeout(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{hang: true})
	s := sender(t, srv, func(c *Config) { c.Timeout = 100 * time.Millisecond })
	start := time.Now()
	err := s.Send(context.Background(), message())
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Send = %v, want a deadline error", err)
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("Send took %v", elapsed)
	}
}

func TestServerRefusalNamesStageAndCodeOnly(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{startTLS: true, failRcpt: true})
	err := sender(t, srv, nil).Send(context.Background(), message())
	var me *Error
	if !errors.As(err, &me) || me.Stage != "rcpt" || me.Code != 550 {
		t.Fatalf("Send = %v", err)
	}
	if strings.Contains(err.Error(), "no such user") {
		t.Fatalf("the reply text is in the error: %v", err)
	}
}

func TestLineBreakInAVisitorValueNeverReachesAHeader(t *testing.T) {
	t.Parallel()
	srv := newFakeServer(t, fakeOptions{startTLS: true})
	s := sender(t, srv, nil)

	// In the body a break is data.
	m := message()
	m.Body = "Name: Eve\r\nBcc: evil@example.net\r\nX-Injected: yes\n"
	if err := s.Send(context.Background(), m); err != nil {
		t.Fatal(err)
	}
	got := srv.got()
	if len(got) != 1 {
		t.Fatalf("sessions = %d", len(got))
	}
	head, _, _ := strings.Cut(got[0].data, "\r\n\r\n")
	if strings.Contains(head, "Bcc") || strings.Contains(head, "X-Injected") || strings.Contains(head, "evil") {
		t.Fatalf("the header section holds visitor text:\n%s", head)
	}

	// In a header it is refused.
	for _, bad := range []string{"visitor@example.net\r\nBcc: evil@example.net", "visitor@example.net\nBcc: evil@example.net", "Eve\r\n <visitor@example.net>"} {
		m := message()
		m.ReplyTo = bad
		if _, err := Build(m); !errors.Is(err, ErrInvalid) {
			t.Errorf("Reply-To %q: Build = %v, want %v", bad, err, ErrInvalid)
		}
	}
	m = message()
	m.Subject = "x\r\nBcc: evil@example.net"
	if _, err := Build(m); !errors.Is(err, ErrInvalid) {
		t.Errorf("Subject: Build = %v", err)
	}
	m = message()
	m.From = "\"Eve\r\nBcc: x@example.net\" <a@example.org>"
	if _, err := Build(m); !errors.Is(err, ErrInvalid) {
		t.Errorf("From: Build = %v", err)
	}
}

func TestBuildRefuses(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		mut  func(*Message)
	}{
		{"no recipient", func(m *Message) { m.To = nil }},
		{"non ASCII reply-to", func(m *Message) { m.ReplyTo = "bü@example.net" }},
		{"two reply-to addresses", func(m *Message) { m.ReplyTo = "a@example.net, b@example.net" }},
		{"reply-to with a display name", func(m *Message) { m.ReplyTo = "Eve <a@example.net>" }},
		{"group syntax", func(m *Message) { m.To = []string{"g: a@example.org;"} }},
		{"non ASCII subject", func(m *Message) { m.Subject = "Grüße" }},
		{"body with NUL", func(m *Message) { m.Body = "a\x00b" }},
		{"body not UTF-8", func(m *Message) { m.Body = "\xff" }},
		{"long subject", func(m *Message) { m.Subject = strings.Repeat("a", MaxSubjectBytes+1) }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			m := message()
			tc.mut(&m)
			if tc.name == "reply-to with a display name" {
				// A display name is allowed by the builder, the contact check refuses it.
				if _, err := Build(m); err != nil {
					t.Fatalf("Build = %v", err)
				}
				return
			}
			if _, err := Build(m); !errors.Is(err, ErrInvalid) {
				t.Fatalf("Build = %v, want %v", err, ErrInvalid)
			}
		})
	}
}

func TestNewSMTPRefuses(t *testing.T) {
	t.Parallel()
	good := Config{Host: "mail.example.org", Port: 587, Security: StartTLS}
	for name, mut := range map[string]func(*Config){
		"no host":      func(c *Config) { c.Host = "" },
		"bad port":     func(c *Config) { c.Port = 0 },
		"bad security": func(c *Config) { c.Security = "none" },
	} {
		cfg := good
		mut(&cfg)
		if _, err := NewSMTP(cfg); err == nil {
			t.Errorf("%s: NewSMTP accepted the config", name)
		}
	}
	if _, err := NewSMTP(good); err != nil {
		t.Fatal(err)
	}
}

func TestLoopback(t *testing.T) {
	t.Parallel()
	for host, want := range map[string]bool{
		"localhost": true, "127.0.0.1": true, "::1": true, "[::1]": true,
		"mailpit": false, "10.0.0.1": false, "mail.example.org": false,
	} {
		if got := Loopback(host); got != want {
			t.Errorf("Loopback(%q) = %v", host, got)
		}
	}
}
