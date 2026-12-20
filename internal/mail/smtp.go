// SPDX-License-Identifier: Apache-2.0

package mail

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"net/smtp"
	"net/textproto"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/secret"
)

// DefaultTimeout bounds one send, from the dial to the end of the conversation.
const DefaultTimeout = 10 * time.Second

// Security is how the connection is protected.
type Security string

// The two ways to protect a connection.
const (
	// StartTLS connects in plain text and upgrades with STARTTLS, usually on port 587.
	StartTLS Security = "starttls"
	// ImplicitTLS starts with TLS, usually on port 465.
	ImplicitTLS Security = "tls"
)

var (
	// ErrNoStartTLS means the server does not offer STARTTLS and plain text is not allowed.
	ErrNoStartTLS = errors.New("mail: server does not offer STARTTLS")
	// ErrNoAuth means the server offers no AUTH mechanism this package uses.
	ErrNoAuth = errors.New("mail: server offers no usable AUTH mechanism")
)

// Error is a failure of the SMTP conversation. Its text names the stage and
// the reply code only: the reply text of a server can echo what was sent.
type Error struct {
	// Stage is dial, tls, greeting, ehlo, starttls, auth, mail, rcpt, data or send.
	Stage string
	// Code is the reply code of the server, or zero.
	Code int
	// Err is the cause. It is not part of the text.
	Err error
}

// Error implements error.
func (e *Error) Error() string {
	if e.Code != 0 {
		return fmt.Sprintf("mail: smtp %s: reply %d", e.Stage, e.Code)
	}
	return "mail: smtp " + e.Stage
}

// Unwrap returns the cause.
func (e *Error) Unwrap() error { return e.Err }

func wrap(stage string, err error) error {
	var tp *textproto.Error
	if errors.As(err, &tp) {
		return &Error{Stage: stage, Code: tp.Code}
	}
	return &Error{Stage: stage, Err: err}
}

// Sender sends one message.
type Sender interface {
	Send(ctx context.Context, m Message) error
}

// Config configures an [SMTP] sender.
type Config struct {
	Host     string
	Port     int
	Security Security
	// AllowPlain lets the conversation, and a login, run without TLS when the
	// server offers none. It is for a local test server only.
	AllowPlain bool
	Username   string
	Password   secret.Secret
	// HeloName is the name sent with EHLO. Empty means localhost.
	HeloName string
	// Timeout bounds one send. Zero means [DefaultTimeout].
	Timeout time.Duration
	// RootCAs verifies the server certificate. Nil means the system roots.
	RootCAs *x509.CertPool
}

// Loopback reports whether host is localhost or a loopback address.
func Loopback(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	addr, err := netip.ParseAddr(strings.Trim(host, "[]"))
	return err == nil && addr.IsLoopback()
}

// SMTP sends mail through one SMTP server.
type SMTP struct{ cfg Config }

var _ Sender = (*SMTP)(nil)

// NewSMTP validates cfg and returns a sender.
func NewSMTP(cfg Config) (*SMTP, error) {
	if cfg.Host == "" || strings.ContainsAny(cfg.Host, " \r\n/") {
		return nil, errors.New("mail: SMTP host is empty or not a host name")
	}
	if cfg.Port < 1 || cfg.Port > 65535 {
		return nil, errors.New("mail: SMTP port is out of range")
	}
	if cfg.Security != StartTLS && cfg.Security != ImplicitTLS {
		return nil, errors.New("mail: SMTP security must be starttls or tls")
	}
	if cfg.Timeout <= 0 {
		cfg.Timeout = DefaultTimeout
	}
	if cfg.HeloName == "" {
		cfg.HeloName = "localhost"
	}
	return &SMTP{cfg: cfg}, nil
}

// Send builds m and sends it. It ends when ctx ends or after the timeout.
func (s *SMTP) Send(ctx context.Context, m Message) (err error) {
	b, err := build(m, time.Now(), rand.Reader)
	if err != nil {
		return err
	}
	cfg := s.cfg
	ctx, cancel := context.WithTimeout(ctx, cfg.Timeout)
	defer cancel()
	defer func() {
		if err != nil && ctx.Err() != nil {
			err = fmt.Errorf("%w (%w)", err, context.Cause(ctx))
		}
	}()

	tlsCfg := &tls.Config{ServerName: cfg.Host, MinVersion: tls.VersionTLS12, RootCAs: cfg.RootCAs}
	var dialer net.Dialer
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(cfg.Host, strconv.Itoa(cfg.Port)))
	if err != nil {
		return wrap("dial", err)
	}
	// A deadline from the context also cuts a conversation that hangs.
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()

	secure := false
	if cfg.Security == ImplicitTLS {
		tc := tls.Client(conn, tlsCfg)
		if err := tc.HandshakeContext(ctx); err != nil {
			_ = conn.Close()
			return wrap("tls", err)
		}
		conn, secure = tc, true
	}
	c, err := smtp.NewClient(conn, cfg.Host)
	if err != nil {
		_ = conn.Close()
		return wrap("greeting", err)
	}
	defer func() { _ = c.Close() }()

	if err := c.Hello(cfg.HeloName); err != nil {
		return wrap("ehlo", err)
	}
	if cfg.Security == StartTLS {
		switch ok, _ := c.Extension("STARTTLS"); {
		case ok:
			if err := c.StartTLS(tlsCfg); err != nil {
				return wrap("starttls", err)
			}
			secure = true
		case !cfg.AllowPlain:
			return ErrNoStartTLS
		}
	}
	if cfg.Username != "" {
		if !secure && !cfg.AllowPlain {
			return wrap("auth", errors.New("refusing to authenticate without TLS"))
		}
		auth, err := chooseAuth(c, cfg.Username, cfg.Password.Reveal())
		if err != nil {
			return err
		}
		if err := c.Auth(auth); err != nil {
			return wrap("auth", err)
		}
	}
	if err := c.Mail(b.from); err != nil {
		return wrap("mail", err)
	}
	for _, r := range b.rcpts {
		if err := c.Rcpt(r); err != nil {
			return wrap("rcpt", err)
		}
	}
	w, err := c.Data()
	if err != nil {
		return wrap("data", err)
	}
	if _, err := w.Write(b.data); err != nil {
		return wrap("data", err)
	}
	if err := w.Close(); err != nil {
		return wrap("data", err)
	}
	_ = c.Quit()
	return nil
}

func chooseAuth(c *smtp.Client, user, pass string) (smtp.Auth, error) {
	_, params := c.Extension("AUTH")
	mechs := strings.Fields(strings.ToUpper(params))
	switch {
	case slices.Contains(mechs, "PLAIN"):
		return plainAuth{user, pass}, nil
	case slices.Contains(mechs, "LOGIN"):
		return &loginAuth{user: user, pass: pass}, nil
	}
	return nil, ErrNoAuth
}

// plainAuth is AUTH PLAIN. The caller decides whether TLS is required, so it
// also works against a local test server.
type plainAuth struct{ user, pass string }

func (a plainAuth) Start(*smtp.ServerInfo) (string, []byte, error) {
	return "PLAIN", []byte("\x00" + a.user + "\x00" + a.pass), nil
}

func (plainAuth) Next(_ []byte, more bool) ([]byte, error) {
	if more {
		return nil, errors.New("unexpected server challenge")
	}
	return nil, nil
}

// loginAuth is AUTH LOGIN, for servers that offer no PLAIN.
type loginAuth struct {
	user, pass string
	step       int
}

func (*loginAuth) Start(*smtp.ServerInfo) (string, []byte, error) { return "LOGIN", nil, nil }

func (a *loginAuth) Next(_ []byte, more bool) ([]byte, error) {
	if !more {
		return nil, nil
	}
	a.step++
	switch a.step {
	case 1:
		return []byte(a.user), nil
	case 2:
		return []byte(a.pass), nil
	default:
		return nil, errors.New("unexpected server challenge")
	}
}
