// SPDX-License-Identifier: Apache-2.0

// Package config reads the settings of the API from the environment, once, at
// start. Every setting has the prefix [Prefix]. A secret is read only from a
// file named in a setting that ends in _FILE: a plain variable with a secret
// is refused.
package config

import (
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"net/netip"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/clientip"
	mailer "github.com/ostendorf-cloud/ostendorf.dev/internal/mail"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/pow"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/secret"
)

// Prefix is the start of the name of every setting.
const Prefix = "OSTENDORF_DEV_API_"

// Secret is a value that prints as [redacted].
type Secret = secret.Secret

// Defaults.
const (
	DefaultListenAddr         = ":8080"
	DefaultContactFrom        = "ostendorf.dev <no-reply@ostendorf.cloud>"
	DefaultLogLevel           = "info"
	DefaultCVDRefreshInterval = 10 * time.Minute
	MinCVDRefreshInterval     = time.Minute
	MaxCVDRefreshInterval     = 24 * time.Hour
)

// Limit is a token bucket: Burst requests at once, one more every Per/Burst.
type Limit struct {
	Burst int
	Per   time.Duration
}

// Limits are the limits of the contact form. They live in process memory.
type Limits struct {
	// Challenge limits the challenges one client fetches.
	Challenge Limit
	// Submit limits the submissions of one client.
	Submit Limit
	// Mail is the ceiling on every mail sent in total.
	Mail Limit
}

// Config is the validated configuration.
type Config struct {
	ListenAddr string
	// MetricsAddr is empty when the metrics listener is off.
	MetricsAddr string
	LogLevel    slog.Level
	// SiteURL is the public address of the site. Its host is the audience of
	// the proof of work and its origin the only origin a submission may have.
	SiteURL *url.URL
	// PublicURL is the public address of the API when it has a host of its
	// own. It is nil when the API shares the host of the site, below /api.
	PublicURL *url.URL
	// TrustedProxies are the proxies whose X-Forwarded-For counts.
	TrustedProxies []netip.Prefix

	// ContactTo is the recipient of every message. It has no default.
	ContactTo string
	// ContactFrom is the sender of every message.
	ContactFrom string
	// SMTP is the sender setup. Host is empty when SMTP is not configured.
	SMTP mailer.Config
	// ChallengeKey and ChallengeKeyPrevious sign and verify challenges.
	ChallengeKey         Secret
	ChallengeKeyPrevious Secret

	// CVDURL and CVDTokenFile configure background reading from cvd.
	CVDURL             string
	CVDTokenFile       string
	CVDRefreshInterval time.Duration

	Limits Limits
}

// Origin returns the origin of the site, scheme and host.
func (c Config) Origin() string { return c.SiteURL.Scheme + "://" + c.SiteURL.Host }

// CrossOrigin returns the origin of the site when the page calls the API on
// another host, and "" when both share one host.
func (c Config) CrossOrigin() string {
	if c.PublicURL == nil {
		return ""
	}
	return c.Origin()
}

// Missing returns the names of the settings that keep the contact form off.
// The API starts without them and answers not_configured.
func (c Config) Missing() []string {
	var missing []string
	if c.ContactTo == "" {
		missing = append(missing, Prefix+"CONTACT_TO")
	}
	if c.SMTP.Host == "" {
		missing = append(missing, Prefix+"SMTP_HOST")
	}
	if c.ChallengeKey.Empty() {
		missing = append(missing, Prefix+"CHALLENGE_KEY_FILE")
	}
	return missing
}

// ContactEnabled reports whether the contact form has every setting it needs.
func (c Config) ContactEnabled() bool { return len(c.Missing()) == 0 }

// ContactPartial reports whether some contact form settings are present while
// required ones are missing.
func (c Config) ContactPartial() bool {
	if c.ContactEnabled() {
		return false
	}
	return c.ContactTo != "" || c.SMTP.Host != "" || !c.ChallengeKey.Empty() ||
		!c.ChallengeKeyPrevious.Empty() || c.SMTP.Username != "" || !c.SMTP.Password.Empty()
}

// CVDEnabled reports whether cvd reading is configured.
func (c Config) CVDEnabled() bool { return c.CVDURL != "" && c.CVDTokenFile != "" }

// Keys returns the challenge keys, the signing key first.
func (c Config) Keys() [][]byte {
	if c.ChallengeKey.Empty() {
		return nil
	}
	keys := [][]byte{[]byte(c.ChallengeKey.Reveal())}
	if !c.ChallengeKeyPrevious.Empty() {
		keys = append(keys, []byte(c.ChallengeKeyPrevious.Reveal()))
	}
	return keys
}

// plainSecrets are settings that would hold a secret in the environment. They
// are refused, with the name of the file setting to use.
var plainSecrets = map[string]string{ //nolint:gosec // Names of refused environment variables, not credentials.
	"SMTP_PASSWORD":          "SMTP_PASSWORD_FILE",
	"CHALLENGE_KEY":          "CHALLENGE_KEY_FILE",
	"CHALLENGE_KEY_PREVIOUS": "CHALLENGE_KEY_PREVIOUS_FILE",
	"CVD_TOKEN":              "CVD_TOKEN_FILE",
}

type loader struct {
	getenv func(string) string
	errs   []error
}

func (l *loader) fail(name, format string, args ...any) {
	l.errs = append(l.errs, fmt.Errorf("%s%s: %s", Prefix, name, fmt.Sprintf(format, args...)))
}

func (l *loader) str(name, def string) string {
	if v := strings.TrimSpace(l.getenv(Prefix + name)); v != "" {
		return v
	}
	return def
}

func (l *loader) integer(name string, def, minimum, maximum int) int {
	raw := l.str(name, "")
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < minimum || n > maximum {
		l.fail(name, "must be a whole number from %d to %d", minimum, maximum)
		return def
	}
	return n
}

func (l *loader) duration(name string, def, minimum, maximum time.Duration) time.Duration {
	raw := l.str(name, "")
	if raw == "" {
		return def
	}
	d, err := time.ParseDuration(raw)
	if err != nil || d < minimum || d > maximum {
		l.fail(name, "must be a duration from %s to %s, such as 10m", minimum, maximum)
		return def
	}
	return d
}

func (l *loader) boolean(name string) bool {
	switch raw := strings.ToLower(l.str(name, "")); raw {
	case "", "false", "0", "no":
		return false
	case "true", "1", "yes":
		return true
	default:
		l.fail(name, "must be true or false")
		return false
	}
}

func (l *loader) limit(prefix string, burst int, per, maxPer time.Duration) Limit {
	return Limit{
		Burst: l.integer(prefix+"_BURST", burst, 1, 100_000),
		Per:   l.duration(prefix+"_PERIOD", per, time.Second, maxPer),
	}
}

// file reads the secret named by the setting name+"_FILE". An unset setting
// gives an empty secret. The value is the content without surrounding white
// space. The error names the setting, never the content.
func (l *loader) file(name string, minLen int) Secret {
	path := l.str(name+"_FILE", "")
	if path == "" {
		return Secret{}
	}
	raw, err := os.ReadFile(path) //nolint:gosec // The path is a setting of the operator.
	if err != nil {
		l.fail(name+"_FILE", "the file cannot be read")
		return Secret{}
	}
	value := strings.TrimSpace(string(raw))
	if value == "" {
		l.fail(name+"_FILE", "the file is empty")
		return Secret{}
	}
	if len(value) < minLen {
		l.fail(name+"_FILE", "the value must have at least %d bytes", minLen)
		return Secret{}
	}
	return secret.New(value)
}

// Load reads and validates the settings with getenv. It returns every problem
// at once.
func Load(getenv func(string) string) (Config, error) {
	l := &loader{getenv: getenv}
	var c Config

	for name, file := range plainSecrets {
		if strings.TrimSpace(getenv(Prefix+name)) != "" {
			l.fail(name, "a secret is never read from a plain setting, use %s%s", Prefix, file)
		}
	}

	c.ListenAddr = l.str("LISTEN_ADDR", DefaultListenAddr)
	c.MetricsAddr = l.str("METRICS_ADDR", "")
	if err := c.LogLevel.UnmarshalText([]byte(l.str("LOG_LEVEL", DefaultLogLevel))); err != nil {
		l.fail("LOG_LEVEL", "must be debug, info, warn or error")
	}
	c.SiteURL = l.siteURL()
	c.PublicURL = l.publicURL(c.SiteURL)

	proxies, err := clientip.ParseCIDRs(l.str("TRUSTED_PROXIES", ""))
	if err != nil {
		l.fail("TRUSTED_PROXIES", "%s", err.Error())
	}
	c.TrustedProxies = proxies

	c.ContactTo = l.address("CONTACT_TO", "", false)
	c.ContactFrom = l.address("CONTACT_FROM", DefaultContactFrom, true)
	l.smtp(&c)

	c.ChallengeKey = l.file("CHALLENGE_KEY", pow.MinKeyLen)
	c.ChallengeKeyPrevious = l.file("CHALLENGE_KEY_PREVIOUS", pow.MinKeyLen)
	if c.ChallengeKey.Empty() && !c.ChallengeKeyPrevious.Empty() {
		l.fail("CHALLENGE_KEY_PREVIOUS_FILE", "needs %sCHALLENGE_KEY_FILE", Prefix)
	}

	l.cvd(&c)

	c.Limits = Limits{
		Challenge: l.limit("CHALLENGE", 10, 20*time.Second, time.Hour),
		Submit:    l.limit("SUBMIT", 5, 10*time.Minute, 24*time.Hour),
		Mail:      l.limit("MAIL", 50, time.Hour, 24*time.Hour),
	}

	if len(l.errs) > 0 {
		return Config{}, errors.Join(l.errs...)
	}
	return c, nil
}

func (l *loader) siteURL() *url.URL {
	raw := l.str("SITE_URL", "")
	if raw == "" {
		l.fail("SITE_URL", "is required, it is the public address of the site such as https://example.org")
		return &url.URL{}
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" ||
		u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		l.fail("SITE_URL", "must be an http or https address with a host, a path is allowed and ignored")
		return &url.URL{}
	}
	return &url.URL{Scheme: u.Scheme, Host: u.Host}
}

func (l *loader) publicURL(site *url.URL) *url.URL {
	raw := l.str("PUBLIC_URL", "")
	if raw == "" {
		return nil
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" ||
		u.User != nil || u.RawQuery != "" || u.Fragment != "" || strings.Trim(u.Path, "/") != "" {
		l.fail("PUBLIC_URL", "must be an http or https address with a host and without a path")
		return nil
	}
	if strings.EqualFold(u.Host, site.Host) {
		l.fail("PUBLIC_URL", "must name another host than %sSITE_URL, leave it empty when the API shares the host of the site", Prefix)
		return nil
	}
	return &url.URL{Scheme: u.Scheme, Host: u.Host}
}

// address reads one mailbox. The value is not shown in an error.
func (l *loader) address(name, def string, required bool) string {
	raw := l.str(name, def)
	if raw == "" {
		if required {
			l.fail(name, "is required")
		}
		return ""
	}
	if _, err := mailer.Build(mailer.Message{From: raw, To: []string{"a@example.org"}, Subject: "x", Body: "x"}); err != nil {
		l.fail(name, "must be one mailbox in plain ASCII, such as name@example.org (the value is not shown)")
		return ""
	}
	if a, err := mail.ParseAddress(raw); err != nil || a.Address == "" {
		l.fail(name, "must be one mailbox (the value is not shown)")
		return ""
	}
	return raw
}

func (l *loader) smtp(c *Config) {
	host := l.str("SMTP_HOST", "")
	security := mailer.Security(strings.ToLower(l.str("SMTP_TLS", string(mailer.StartTLS))))
	defaultPort := 587
	switch security {
	case mailer.StartTLS:
	case mailer.ImplicitTLS:
		defaultPort = 465
	default:
		l.fail("SMTP_TLS", "must be starttls or tls")
		security = mailer.StartTLS
	}
	port := l.integer("SMTP_PORT", defaultPort, 1, 65535)
	insecure := l.boolean("SMTP_INSECURE")
	user := l.str("SMTP_USERNAME", "")
	password := l.file("SMTP_PASSWORD", 1)
	if user == "" && !password.Empty() {
		l.fail("SMTP_PASSWORD_FILE", "needs %sSMTP_USERNAME", Prefix)
	}
	if host != "" && (strings.ContainsAny(host, " /@") || strings.Contains(host, "://")) {
		l.fail("SMTP_HOST", "must be a host name or address without a scheme or a path")
		host = ""
	}
	c.SMTP = mailer.Config{
		Host:       host,
		Port:       port,
		Security:   security,
		AllowPlain: host != "" && (insecure || mailer.Loopback(host)),
		Username:   user,
		Password:   password,
		HeloName:   "ostendorf.dev",
	}
}

func (l *loader) cvd(c *Config) {
	rawURL := l.str("CVD_URL", "")
	tokenFile := l.str("CVD_TOKEN_FILE", "")
	c.CVDRefreshInterval = l.duration("CVD_REFRESH_INTERVAL", DefaultCVDRefreshInterval, MinCVDRefreshInterval, MaxCVDRefreshInterval)

	if rawURL != "" && tokenFile == "" {
		l.fail("CVD_TOKEN_FILE", "is required when %sCVD_URL is set", Prefix)
	}
	if tokenFile != "" && rawURL == "" {
		l.fail("CVD_URL", "is required when %sCVD_TOKEN_FILE is set", Prefix)
	}
	if rawURL != "" {
		u, err := url.Parse(rawURL)
		local := err == nil && u.Scheme == "http" && slices.Contains([]string{"localhost", "127.0.0.1", "::1"}, u.Hostname())
		if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.ForceQuery || (u.Scheme != "https" && !local) {
			l.fail("CVD_URL", "must be an https address, or http on loopback, without credentials or query")
		} else {
			c.CVDURL = strings.TrimRight(u.String(), "/")
		}
	}
	if tokenFile != "" {
		tok := l.file("CVD_TOKEN", 1)
		if !tok.Empty() {
			if strings.ContainsAny(tok.Reveal(), " \t\r\n") {
				l.fail("CVD_TOKEN_FILE", "the token must not contain whitespace")
			} else {
				c.CVDTokenFile = tokenFile
			}
		}
	}
}
