// SPDX-License-Identifier: Apache-2.0

package config_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/config"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/mail"
)

const (
	keyValue      = "0123456789abcdef0123456789abcdef-current"
	previousValue = "fedcba9876543210fedcba9876543210-previous"
	passwordValue = "s3cret-smtp-password" //nolint:gosec // A test value, not a credential.
)

func env(vars map[string]string) func(string) string {
	return func(name string) string { return vars[name] }
}

func writeFile(t *testing.T, dir, name, content string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

// full returns the settings of a configured form, with secret files in a new directory.
func full(t *testing.T) map[string]string {
	t.Helper()
	dir := t.TempDir()
	p := config.Prefix
	return map[string]string{
		p + "SITE_URL":                    "https://ostendorf.example",
		p + "CONTACT_TO":                  "owner@example.org",
		p + "SMTP_HOST":                   "mail.example.org",
		p + "SMTP_USERNAME":               "mailer",
		p + "SMTP_PASSWORD_FILE":          writeFile(t, dir, "pw", passwordValue+"\n"),
		p + "CHALLENGE_KEY_FILE":          writeFile(t, dir, "key", keyValue+"\n"),
		p + "CHALLENGE_KEY_PREVIOUS_FILE": writeFile(t, dir, "prev", previousValue),
	}
}

func TestLoadDefaults(t *testing.T) {
	t.Parallel()
	c, err := config.Load(env(map[string]string{config.Prefix + "SITE_URL": "https://ostendorf.example/"}))
	if err != nil {
		t.Fatal(err)
	}
	if c.ListenAddr != ":8080" || c.MetricsAddr != "" || c.LogLevel != slog.LevelInfo {
		t.Errorf("config = %+v", c)
	}
	if c.Origin() != "https://ostendorf.example" || c.SiteURL.Hostname() != "ostendorf.example" {
		t.Errorf("origin = %s", c.Origin())
	}
	if c.ContactFrom != "ostendorf.dev <no-reply@ostendorf.cloud>" || c.ContactTo != "" {
		t.Errorf("from = %q, to = %q", c.ContactFrom, c.ContactTo)
	}
	if c.ContactEnabled() || len(c.Missing()) != 3 {
		t.Errorf("Missing = %v", c.Missing())
	}
	want := config.Limits{
		Challenge: config.Limit{Burst: 10, Per: 20 * time.Second},
		Submit:    config.Limit{Burst: 5, Per: 10 * time.Minute},
		Mail:      config.Limit{Burst: 50, Per: time.Hour},
	}
	if c.Limits != want {
		t.Errorf("limits = %+v", c.Limits)
	}
	if c.SMTP.Port != 587 || c.SMTP.Security != mail.StartTLS || c.SMTP.AllowPlain {
		t.Errorf("smtp = %+v", c.SMTP)
	}
	if c.CVDEnabled() || c.CVDRefreshInterval != config.DefaultCVDRefreshInterval {
		t.Errorf("cvd = enabled:%v interval:%v", c.CVDEnabled(), c.CVDRefreshInterval)
	}
	if c.ContactPartial() {
		t.Error("ContactPartial = true with no contact settings")
	}
}

func TestLoadEverySetting(t *testing.T) {
	t.Parallel()
	vars := full(t)
	p := config.Prefix
	vars[p+"LISTEN_ADDR"] = "127.0.0.1:9000"
	vars[p+"METRICS_ADDR"] = ":9090"
	vars[p+"LOG_LEVEL"] = "debug"
	vars[p+"TRUSTED_PROXIES"] = "10.0.0.0/8, fd00::/8"
	vars[p+"CONTACT_FROM"] = "Site <site@example.org>"
	vars[p+"SMTP_PORT"] = "2525"
	vars[p+"SMTP_TLS"] = "TLS"
	vars[p+"SMTP_INSECURE"] = "true"
	vars[p+"CHALLENGE_BURST"] = "3"
	vars[p+"CHALLENGE_PERIOD"] = "1m"
	vars[p+"SUBMIT_BURST"] = "2"
	vars[p+"SUBMIT_PERIOD"] = "1h"
	vars[p+"MAIL_BURST"] = "7"
	vars[p+"MAIL_PERIOD"] = "2h"
	c, err := config.Load(env(vars))
	if err != nil {
		t.Fatal(err)
	}
	if c.ListenAddr != "127.0.0.1:9000" || c.MetricsAddr != ":9090" || c.LogLevel != slog.LevelDebug {
		t.Errorf("config = %+v", c)
	}
	if len(c.TrustedProxies) != 2 || c.ContactTo != "owner@example.org" || c.ContactFrom != "Site <site@example.org>" {
		t.Errorf("config = %+v", c)
	}
	if c.SMTP.Host != "mail.example.org" || c.SMTP.Port != 2525 || c.SMTP.Security != mail.ImplicitTLS ||
		!c.SMTP.AllowPlain || c.SMTP.Username != "mailer" || c.SMTP.Password.Reveal() != passwordValue {
		t.Errorf("smtp = %+v", c.SMTP)
	}
	keys := c.Keys()
	if len(keys) != 2 || string(keys[0]) != keyValue || string(keys[1]) != previousValue {
		t.Errorf("keys = %q", keys)
	}
	if !c.ContactEnabled() {
		t.Errorf("Missing = %v", c.Missing())
	}
	if c.Limits.Mail != (config.Limit{Burst: 7, Per: 2 * time.Hour}) || c.Limits.Challenge.Burst != 3 || c.Limits.Submit.Per != time.Hour {
		t.Errorf("limits = %+v", c.Limits)
	}
}

func TestImplicitTLSDefaultPortAndLoopback(t *testing.T) {
	t.Parallel()
	vars := map[string]string{
		config.Prefix + "SITE_URL":  "http://localhost:3000",
		config.Prefix + "SMTP_HOST": "127.0.0.1",
		config.Prefix + "SMTP_TLS":  "tls",
	}
	c, err := config.Load(env(vars))
	if err != nil {
		t.Fatal(err)
	}
	if c.SMTP.Port != 465 || !c.SMTP.AllowPlain {
		t.Errorf("smtp = %+v", c.SMTP)
	}
}

func TestLoadRefuses(t *testing.T) {
	t.Parallel()
	p := config.Prefix
	tests := []struct {
		name string
		set  map[string]string
		want string
	}{
		{"no site url", map[string]string{p + "SITE_URL": ""}, "SITE_URL: is required"},
		{"site url with a query", map[string]string{p + "SITE_URL": "https://example.org/?a=b"}, "SITE_URL"},
		{"site url with another scheme", map[string]string{p + "SITE_URL": "ftp://example.org"}, "SITE_URL"},
		{"public url with a path", map[string]string{p + "PUBLIC_URL": "https://api.ostendorf.example/api"}, "PUBLIC_URL: must be"},
		{"public url without a scheme", map[string]string{p + "PUBLIC_URL": "api.ostendorf.example"}, "PUBLIC_URL: must be"},
		{"public url on the host of the site", map[string]string{p + "PUBLIC_URL": "https://ostendorf.example"}, "PUBLIC_URL: must name another host"},
		{"plain smtp password", map[string]string{p + "SMTP_PASSWORD": "x"}, "SMTP_PASSWORD_FILE"},
		{"plain challenge key", map[string]string{p + "CHALLENGE_KEY": "x"}, "CHALLENGE_KEY_FILE"},
		{"plain previous challenge key", map[string]string{p + "CHALLENGE_KEY_PREVIOUS": "x"}, "CHALLENGE_KEY_PREVIOUS_FILE"},
		{"missing key file", map[string]string{p + "CHALLENGE_KEY_FILE": "/nonexistent/key"}, "the file cannot be read"},
		{"short key", map[string]string{p + "CHALLENGE_KEY_FILE": "SHORT"}, "at least 32 bytes"},
		{"bad level", map[string]string{p + "LOG_LEVEL": "loud"}, "LOG_LEVEL"},
		{"bad port", map[string]string{p + "SMTP_PORT": "70000"}, "SMTP_PORT"},
		{"bad tls mode", map[string]string{p + "SMTP_TLS": "none"}, "SMTP_TLS"},
		{"bad bool", map[string]string{p + "SMTP_INSECURE": "maybe"}, "SMTP_INSECURE"},
		{"bad recipient", map[string]string{p + "CONTACT_TO": "not an address"}, "CONTACT_TO"},
		{"bad sender", map[string]string{p + "CONTACT_FROM": "x"}, "CONTACT_FROM"},
		{"proxies cover everything", map[string]string{p + "TRUSTED_PROXIES": "0.0.0.0/0"}, "TRUSTED_PROXIES"},
		{"bad limit", map[string]string{p + "MAIL_BURST": "0"}, "MAIL_BURST"},
		{"bad period", map[string]string{p + "MAIL_PERIOD": "soon"}, "MAIL_PERIOD"},
		{"smtp host with a scheme", map[string]string{p + "SMTP_HOST": "smtp://mail.example.org"}, "SMTP_HOST"},
		{"password without a user", map[string]string{p + "SMTP_USERNAME": ""}, "SMTP_USERNAME"},
		{"previous key alone", map[string]string{p + "CHALLENGE_KEY_FILE": ""}, "needs"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			vars := full(t)
			dir := t.TempDir()
			for k, v := range tc.set {
				if k == p+"CHALLENGE_KEY_FILE" && v == "SHORT" {
					v = writeFile(t, dir, "short", "short")
				}
				vars[k] = v
			}
			_, err := config.Load(env(vars))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("Load = %v, want an error with %q", err, tc.want)
			}
			for _, leak := range []string{keyValue, previousValue, passwordValue, "owner@example.org"} {
				if strings.Contains(err.Error(), leak) {
					t.Fatalf("the error holds a value: %v", err)
				}
			}
		})
	}
}

func TestLoadReportsEveryProblem(t *testing.T) {
	t.Parallel()
	p := config.Prefix
	_, err := config.Load(env(map[string]string{p + "LOG_LEVEL": "loud", p + "SMTP_PORT": "0", p + "SMTP_PASSWORD": "x"}))
	if err == nil {
		t.Fatal("Load accepted the settings")
	}
	for _, name := range []string{"SITE_URL", "LOG_LEVEL", "SMTP_PORT", "SMTP_PASSWORD"} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("the error does not name %s: %v", name, err)
		}
	}
}

func TestSecretsNeverPrint(t *testing.T) {
	t.Parallel()
	c, err := config.Load(env(full(t)))
	if err != nil {
		t.Fatal(err)
	}
	secrets := []string{keyValue, previousValue, passwordValue}

	var logged bytes.Buffer
	slog.New(slog.NewJSONHandler(&logged, nil)).Info("config", "config", c, "key", c.ChallengeKey, "smtp", c.SMTP)
	encoded, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	outputs := map[string]string{
		"%v":   fmt.Sprintf("%v", c),
		"%+v":  fmt.Sprintf("%+v", c),
		"%#v":  fmt.Sprintf("%#v", c),
		"%s":   fmt.Sprintf("%s %s", c.ChallengeKey, c.SMTP.Password),
		"%q":   fmt.Sprintf("%q", c.ChallengeKeyPrevious),
		"%x":   fmt.Sprintf("%x", c.SMTP.Password),
		"json": string(encoded),
		"log":  logged.String(),
	}
	for name, out := range outputs {
		for _, s := range secrets {
			if strings.Contains(out, s) {
				t.Errorf("%s prints a secret: %s", name, out)
			}
		}
	}
	if got := fmt.Sprint(c.ChallengeKey); got != "[redacted]" {
		t.Errorf("String = %q", got)
	}
}

// The chart passes the public address of the site, and that has the ingress path.
func TestSiteURLWithAPathKeepsTheOrigin(t *testing.T) {
	t.Parallel()
	c, err := config.Load(env(map[string]string{config.Prefix + "SITE_URL": "https://example.org/site"}))
	if err != nil {
		t.Fatal(err)
	}
	if c.Origin() != "https://example.org" {
		t.Fatalf("origin = %q", c.Origin())
	}
}

func TestCVDConfig(t *testing.T) {
	t.Parallel()
	p := config.Prefix
	dir := t.TempDir()
	const token = "cvd-reader-secret-token-value" //nolint:gosec // A test value, not a credential.
	tokenFile := writeFile(t, dir, "cvd-token", token+"\n")
	wsTokenFile := writeFile(t, dir, "ws-token", "bad token\n")

	t.Run("valid https and loopback http", func(t *testing.T) {
		t.Parallel()
		for _, u := range []string{"https://cvd.ostendorf.cloud/", "http://127.0.0.1:8081"} {
			c, err := config.Load(env(map[string]string{
				p + "SITE_URL":             "https://ostendorf.example",
				p + "CVD_URL":              u,
				p + "CVD_TOKEN_FILE":       tokenFile,
				p + "CVD_REFRESH_INTERVAL": "5m",
			}))
			if err != nil {
				t.Fatalf("%s: %v", u, err)
			}
			if !c.CVDEnabled() || c.CVDRefreshInterval != 5*time.Minute || c.CVDTokenFile != tokenFile {
				t.Fatalf("cvd = %+v", c)
			}
			if strings.HasSuffix(c.CVDURL, "/") {
				t.Errorf("trailing slash not trimmed: %q", c.CVDURL)
			}
		}
	})

	refused := []struct {
		name string
		vars map[string]string
		want string
	}{
		{"plain cvd token", map[string]string{p + "CVD_TOKEN": token}, "CVD_TOKEN_FILE"},
		{"url without token file", map[string]string{p + "CVD_URL": "https://cvd.example"}, "CVD_TOKEN_FILE"},
		{"token file without url", map[string]string{p + "CVD_TOKEN_FILE": tokenFile}, "CVD_URL"},
		{"non-loopback http", map[string]string{p + "CVD_URL": "http://cvd.example", p + "CVD_TOKEN_FILE": tokenFile}, "CVD_URL"},
		{"interval too short", map[string]string{p + "CVD_REFRESH_INTERVAL": "30s"}, "CVD_REFRESH_INTERVAL"},
		{"interval too long", map[string]string{p + "CVD_REFRESH_INTERVAL": "25h"}, "CVD_REFRESH_INTERVAL"},
		{"token with whitespace", map[string]string{p + "CVD_URL": "https://cvd.example", p + "CVD_TOKEN_FILE": wsTokenFile}, "CVD_TOKEN_FILE"},
		{"missing token file", map[string]string{p + "CVD_URL": "https://cvd.example", p + "CVD_TOKEN_FILE": "/nonexistent/cvd-token"}, "CVD_TOKEN_FILE"},
	}
	for _, tc := range refused {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			vars := map[string]string{p + "SITE_URL": "https://ostendorf.example"}
			for k, v := range tc.vars {
				vars[k] = v
			}
			_, err := config.Load(env(vars))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("Load = %v, want %q", err, tc.want)
			}
			if strings.Contains(err.Error(), token) {
				t.Fatalf("error leaked token: %v", err)
			}
		})
	}
}

func TestPublicURL(t *testing.T) {
	t.Parallel()
	p := config.Prefix
	for _, tc := range []struct{ name, publicURL, want string }{
		{"shared host", "", ""},
		{"own host", "https://api.example.org/", "https://example.org"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			c, err := config.Load(env(map[string]string{p + "SITE_URL": "https://example.org/site", p + "PUBLIC_URL": tc.publicURL}))
			if err != nil {
				t.Fatal(err)
			}
			if got := c.CrossOrigin(); got != tc.want {
				t.Fatalf("CrossOrigin = %q, want %q", got, tc.want)
			}
		})
	}
}
