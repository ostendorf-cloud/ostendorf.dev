package apiconfig

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/contact"
	govuemail "github.com/ostendorf-cloud/govue/mail"
)

// testKey is 32 bytes as hex, the shortest key pow accepts. It is a test
// fixture, not a key of any deployment.
const testKey = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

// testKeyOther is a second, different 32 byte fixture.
const testKeyOther = "ff0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

func TestLoadContactDefaults(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if got := cfg.SiteURL.String(); got != DefaultSiteURL {
		t.Errorf("SiteURL = %q, want %q", got, DefaultSiteURL)
	}
	if got := cfg.Contact.To.Address; got != "simon@ostendorf.dev" {
		t.Errorf("Contact.To = %q, want simon@ostendorf.dev", got)
	}
	if got := cfg.Contact.From.Name + "|" + cfg.Contact.From.Address; got != "ostendorf.dev|no-reply@ostendorf.cloud" {
		t.Errorf("Contact.From = %q, want the site name and no-reply@ostendorf.cloud", got)
	}
	if cfg.Contact.SMTP != nil {
		t.Errorf("Contact.SMTP = %+v, want nil without SMTP_HOST", cfg.Contact.SMTP)
	}
	if len(cfg.Contact.ChallengeKey) != 0 || len(cfg.Contact.ChallengeKeyPrevious) != 0 {
		t.Error("a challenge key is set without a variable")
	}
	if cfg.Contact.Configured() {
		t.Error("Contact.Configured() = true without key and SMTP host")
	}
	want := map[string]Limit{
		"RateLimit": {Burst: DefaultRateLimitBurst, Per: DefaultRateLimitPer},
		"Challenge": {Burst: contact.DefaultChallengeBurst, Per: contact.DefaultChallengePer},
		"Submit":    {Burst: contact.DefaultClientBurst, Per: contact.DefaultClientPer},
		"Mail":      {Burst: contact.DefaultMailBurst, Per: contact.DefaultMailPer},
	}
	got := map[string]Limit{
		"RateLimit": cfg.RateLimit,
		"Challenge": cfg.Contact.Challenge,
		"Submit":    cfg.Contact.Submit,
		"Mail":      cfg.Contact.Mail,
	}
	for name, limit := range want {
		if got[name] != limit {
			t.Errorf("%s = %+v, want %+v", name, got[name], limit)
		}
	}
}

func TestLoadContactOverrides(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(map[string]string{
		"SITE_URL":                   "https://example.test",
		"CONTACT_TO":                 "owner@example.test",
		"CONTACT_FROM":               "Example <no-reply@example.test>",
		"SMTP_HOST":                  "mail.example.test",
		"SMTP_PORT":                  "465",
		"SMTP_USERNAME":              "user",
		"SMTP_PASSWORD":              "secret",
		"CHALLENGE_KEY":              testKey,
		"CHALLENGE_KEY_PREVIOUS":     testKeyOther,
		"RATE_LIMIT_BURST":           "7",
		"RATE_LIMIT_PER":             "30s",
		"CHALLENGE_RATE_LIMIT_BURST": "2",
		"CHALLENGE_RATE_LIMIT_PER":   "5s",
		"CONTACT_RATE_LIMIT_BURST":   "3",
		"CONTACT_RATE_LIMIT_PER":     "2h",
		"MAIL_RATE_LIMIT_BURST":      "9",
		"MAIL_RATE_LIMIT_PER":        "3h",
	}))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.SiteURL.Host != "example.test" {
		t.Errorf("SiteURL.Host = %q, want example.test", cfg.SiteURL.Host)
	}
	if cfg.Contact.To.Address != "owner@example.test" || cfg.Contact.From.Address != "no-reply@example.test" {
		t.Errorf("addresses = %v, %v", cfg.Contact.To, cfg.Contact.From)
	}
	smtp := cfg.Contact.SMTP
	if smtp == nil {
		t.Fatal("Contact.SMTP = nil, want the server")
	}
	if smtp.Host != "mail.example.test" || smtp.Port != 465 || smtp.Security != govuemail.ImplicitTLS {
		t.Errorf("SMTP = host %q port %d security %v, want mail.example.test 465 implicit-tls", smtp.Host, smtp.Port, smtp.Security)
	}
	if smtp.HeloName != "example.test" {
		t.Errorf("SMTP.HeloName = %q, want the site host", smtp.HeloName)
	}
	if len(cfg.Contact.ChallengeKey) != 32 || len(cfg.Contact.ChallengeKeyPrevious) != 32 {
		t.Errorf("key lengths = %d and %d, want 32 and 32", len(cfg.Contact.ChallengeKey), len(cfg.Contact.ChallengeKeyPrevious))
	}
	if bytes.Equal(cfg.Contact.ChallengeKey, cfg.Contact.ChallengeKeyPrevious) {
		t.Error("the previous key equals the current key")
	}
	if !cfg.Contact.Configured() {
		t.Error("Contact.Configured() = false with key and SMTP host")
	}
	checks := []struct {
		name string
		got  Limit
		want Limit
	}{
		{"RateLimit", cfg.RateLimit, Limit{7, 30 * time.Second}},
		{"Challenge", cfg.Contact.Challenge, Limit{2, 5 * time.Second}},
		{"Submit", cfg.Contact.Submit, Limit{3, 2 * time.Hour}},
		{"Mail", cfg.Contact.Mail, Limit{9, 3 * time.Hour}},
	}
	for _, c := range checks {
		if c.got != c.want {
			t.Errorf("%s = %+v, want %+v", c.name, c.got, c.want)
		}
	}
}

// writeSecret writes value into a file below a test directory and returns
// the path, the shape the chart mounts.
func writeSecret(t *testing.T, name, value string) string {
	t.Helper()

	path := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(path, []byte(value+"\n"), 0o600); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	return path
}

func TestLoadContactReadsSecretsFromFiles(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(map[string]string{
		"SMTP_HOST":                   "mail.example.test",
		"SMTP_USERNAME_FILE":          writeSecret(t, "username", "user"),
		"SMTP_PASSWORD_FILE":          writeSecret(t, "password", "secret"),
		"CHALLENGE_KEY_FILE":          writeSecret(t, "key", testKey),
		"CHALLENGE_KEY_PREVIOUS_FILE": writeSecret(t, "previous", testKeyOther),
	}))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.Contact.SMTP == nil || cfg.Contact.SMTP.Username != "user" || cfg.Contact.SMTP.Password.Reveal() != "secret" {
		t.Error("SMTP credentials were not read from their files")
	}
	if len(cfg.Contact.ChallengeKey) != 32 || len(cfg.Contact.ChallengeKeyPrevious) != 32 {
		t.Errorf("key lengths = %d and %d, want 32 and 32", len(cfg.Contact.ChallengeKey), len(cfg.Contact.ChallengeKeyPrevious))
	}
}

func TestLoadContactRejectsInvalidValues(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		env  map[string]string
		is   error
	}{
		{name: "key not hex", env: map[string]string{"CHALLENGE_KEY": strings.Repeat("zz", 32)}, is: errKeyNotHex},
		{name: "key too short", env: map[string]string{"CHALLENGE_KEY": "00ff"}, is: errKeyTooShort},
		{name: "previous key not hex", env: map[string]string{"CHALLENGE_KEY": testKey, "CHALLENGE_KEY_PREVIOUS": "xyz"}, is: errKeyNotHex},
		{name: "previous key without a key", env: map[string]string{"CHALLENGE_KEY_PREVIOUS": testKey}, is: errPreviousWithoutKey},
		{name: "key and its file twin", env: map[string]string{"CHALLENGE_KEY": testKey, "CHALLENGE_KEY_FILE": "/nonexistent"}},
		{name: "key file missing", env: map[string]string{"CHALLENGE_KEY_FILE": "/nonexistent/key"}},
		{name: "recipient not an address", env: map[string]string{"CONTACT_TO": "not an address"}},
		{name: "sender not an address", env: map[string]string{"CONTACT_FROM": "<>"}},
		{name: "site url without a scheme", env: map[string]string{"SITE_URL": "ostendorf.dev"}},
		{name: "smtp port not a number", env: map[string]string{"SMTP_HOST": "mail.example.test", "SMTP_PORT": "abc"}},
		{name: "smtp username without a password", env: map[string]string{"SMTP_HOST": "mail.example.test", "SMTP_USERNAME": "user"}},
		{name: "rate limit burst zero", env: map[string]string{"RATE_LIMIT_BURST": "0"}},
		{name: "mail ceiling period too long", env: map[string]string{"MAIL_RATE_LIMIT_PER": "48h"}},
		{name: "contact burst no number", env: map[string]string{"CONTACT_RATE_LIMIT_BURST": "many"}},
		{name: "challenge period no duration", env: map[string]string{"CHALLENGE_RATE_LIMIT_PER": "soon"}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg, err := Load(env(tc.env))
			if err == nil {
				t.Fatalf("Load() = %+v, error = nil, want an error", cfg)
			}
			if tc.is != nil && !errors.Is(err, tc.is) {
				t.Errorf("Load() error = %v, want it to wrap %v", err, tc.is)
			}
		})
	}
}

func TestLoadContactErrorsNameNoValue(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{
		"CHALLENGE_KEY": "hunter2" + strings.Repeat("zz", 32),
		"SMTP_HOST":     "mail.example.test",
		"SMTP_PASSWORD": "hunter3",
	}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	for _, leak := range []string{"hunter2", "hunter3"} {
		if strings.Contains(err.Error(), leak) {
			t.Errorf("Load() error quotes a secret value: %v", err)
		}
	}
}

func TestLoadContactReportsEveryProblemAtOnce(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{
		"CHALLENGE_KEY": "00ff",
		"CONTACT_TO":    "not an address",
		"SMTP_HOST":     "mail.example.test",
		"SMTP_PORT":     "abc",
		"LOG_LEVEL":     "verbose",
	}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	if !errors.Is(err, errKeyTooShort) {
		t.Errorf("Load() error = %v, want the key problem among them", err)
	}
	joined, ok := errors.Unwrap(err).(interface{ Unwrap() []error })
	if !ok || len(joined.Unwrap()) < 4 {
		t.Errorf("Load() error = %v, want at least four joined problems", err)
	}
}

func TestLoadContactSMTPNeedsAHostToBeRead(t *testing.T) {
	t.Parallel()

	// A port without a host is the switched off mail, not a mistake.
	cfg, err := Load(env(map[string]string{"SMTP_PORT": "2525", "SMTP_USERNAME": "user"}))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.Contact.SMTP != nil {
		t.Error("Contact.SMTP is set without SMTP_HOST")
	}
}
