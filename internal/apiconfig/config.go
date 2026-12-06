// Package apiconfig loads and validates the API image's environment once,
// in cmd/api's main, aggregating every problem into one error. The API reads
// cvd without a token. The contact form holds the only secrets: the proof of
// work challenge keys and the SMTP credentials. Each has a _FILE twin, and
// the chart mounts them as files so no value sits in the environment.
package apiconfig

import (
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"net/netip"
	"net/url"
	"strings"
	"time"

	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/contact"
	"github.com/ostendorf-cloud/govue/envconf"
	"github.com/ostendorf-cloud/govue/logging"
	govuemail "github.com/ostendorf-cloud/govue/mail"
	"github.com/ostendorf-cloud/govue/pow"
)

const (
	// DefaultCVDCacheTTL is how long a copy of the cv document counts as
	// fresh when CVD_CACHE_TTL is unset.
	DefaultCVDCacheTTL = 5 * time.Minute
	// DefaultCVDTimeout bounds one call to cvd when CVD_TIMEOUT is unset.
	DefaultCVDTimeout = 5 * time.Second

	// DefaultSiteURL is the public origin when SITE_URL is unset. Its host is
	// the audience of a proof of work challenge, its origin the one origin
	// the contact routes trust.
	DefaultSiteURL = "https://ostendorf.dev"
	// DefaultContactFrom is the sender of every contact mail when CONTACT_FROM
	// is unset, the owner's decision of 2026-12-03.
	DefaultContactFrom = "ostendorf.dev <no-reply@ostendorf.cloud>"

	// DefaultRateLimitBurst is the burst of the general per client limit when
	// RATE_LIMIT_BURST is unset, the same as the frontend's.
	DefaultRateLimitBurst = 120
	// DefaultRateLimitPer is the refill period of the general per client
	// limit when RATE_LIMIT_PER is unset.
	DefaultRateLimitPer = time.Minute

	minCVDCacheTTL = time.Second
	maxCVDCacheTTL = 24 * time.Hour
	minCVDTimeout  = time.Second
	maxCVDTimeout  = 30 * time.Second
)

// CVD is how the API reads the cv document from cvd, the cv service. None of
// its fields is a secret.
type CVD struct {
	// URL is the base URL of cvd, without a path suffix or a trailing slash.
	// It has no default: the address is the operator's decision. Nil means
	// no cvd is configured: the API still runs and its cv route answers 503.
	URL *url.URL
	// CacheTTL is the age after which a request triggers a refresh.
	CacheTTL time.Duration
	// Timeout bounds one call to cvd.
	Timeout time.Duration
}

// Limit is a token bucket: Burst requests at once, one more every Per/Burst.
type Limit struct {
	Burst int
	Per   time.Duration
}

// Contact is the contact form's configuration. Only the keys and the SMTP
// credentials are secrets. A missing key or a missing SMTP host is not an
// error: both contact routes then answer 503 not_configured.
type Contact struct {
	// To and From are the fixed envelope of every contact mail.
	To   *mail.Address
	From *mail.Address
	// SMTP is the mail submission server, read by govue's mail.LoadConfig.
	// Nil when SMTP_HOST is unset.
	SMTP *govuemail.Config
	// ChallengeKey signs the proof of work challenges. Empty when unset.
	ChallengeKey []byte
	// ChallengeKeyPrevious still verifies a challenge issued under a key
	// that was just rotated out. It never signs and needs ChallengeKey.
	ChallengeKeyPrevious []byte
	// Challenge limits the challenge route, Submit the submission route, both
	// per client. Mail is the ceiling on every mail sent in total.
	Challenge Limit
	Submit    Limit
	Mail      Limit
}

// Configured reports whether both contact routes can serve: a signing key
// and a mail server are set.
func (c Contact) Configured() bool {
	return len(c.ChallengeKey) > 0 && c.SMTP != nil
}

// Config is every setting the API reads from the environment.
type Config struct {
	// Addr is the public HTTP listener's address.
	Addr string
	// MetricsAddr is the metrics listener's address: /healthz, /readyz and
	// /metrics, reached only from inside the cluster, never through the
	// chart's own Ingress.
	MetricsAddr string
	LogLevel    slog.Level
	// TrustedProxies are the reverse proxies whose X-Forwarded-For header is
	// believed when resolving a client's address for the access log. Empty
	// trusts nothing, so a client behind a proxy then logs as the proxy.
	TrustedProxies []netip.Prefix
	// AllowPlainHTTP drops the Strict-Transport-Security header, for a plain
	// HTTP development run.
	AllowPlainHTTP bool
	// CVD is the connection to cvd, from which the API serves the cv data.
	CVD CVD
	// SiteURL is the site's public origin, as the frontend reads it too.
	SiteURL *url.URL
	// RateLimit bounds every request of one client address to the contact
	// routes, in front of the contact handlers' own limits.
	RateLimit Limit
	// Contact is the contact form.
	Contact Contact
}

// Load reads every setting through envconf, so a misconfigured deployment
// reports every mistake on the first start instead of one per restart.
func Load(getenv func(string) string) (Config, error) {
	l := envconf.New(getenv)

	cfg := Config{
		Addr:           l.String("ADDR", ":8080"),
		MetricsAddr:    l.String("METRICS_ADDR", ":9090"),
		AllowPlainHTTP: l.Bool("ALLOW_PLAIN_HTTP", false),
		SiteURL:        l.URL("SITE_URL", DefaultSiteURL),
		RateLimit: Limit{
			Burst: l.Int("RATE_LIMIT_BURST", DefaultRateLimitBurst, 1, 100_000),
			Per:   l.Duration("RATE_LIMIT_PER", DefaultRateLimitPer, time.Second, time.Hour),
		},
		Contact: Contact{
			Challenge: Limit{
				Burst: l.Int("CHALLENGE_RATE_LIMIT_BURST", contact.DefaultChallengeBurst, 1, 100_000),
				Per:   l.Duration("CHALLENGE_RATE_LIMIT_PER", contact.DefaultChallengePer, time.Second, time.Hour),
			},
			Submit: Limit{
				Burst: l.Int("CONTACT_RATE_LIMIT_BURST", contact.DefaultClientBurst, 1, 100_000),
				Per:   l.Duration("CONTACT_RATE_LIMIT_PER", contact.DefaultClientPer, time.Second, 24*time.Hour),
			},
			Mail: Limit{
				Burst: l.Int("MAIL_RATE_LIMIT_BURST", contact.DefaultMailBurst, 1, 100_000),
				Per:   l.Duration("MAIL_RATE_LIMIT_PER", contact.DefaultMailPer, time.Second, 24*time.Hour),
			},
		},
	}

	var problems []error
	level, err := logging.Level(l.String("LOG_LEVEL", "info"))
	if err != nil {
		problems = append(problems, err)
	}
	cfg.LogLevel = level

	proxies, err := clientip.ParseCIDRs(l.String("TRUSTED_PROXIES", ""))
	if err != nil {
		problems = append(problems, err)
	}
	cfg.TrustedProxies = proxies

	// CVD_URL is optional and has no default. Unset leaves the URL nil, set
	// goes through envconf's URL, which reports a bad value as a problem
	// without quoting it. The tuning values are checked either way, so a
	// mistake shows on the first start and not when cvd is added later.
	cfg.CVD = CVD{
		CacheTTL: l.Duration("CVD_CACHE_TTL", DefaultCVDCacheTTL, minCVDCacheTTL, maxCVDCacheTTL),
		Timeout:  l.Duration("CVD_TIMEOUT", DefaultCVDTimeout, minCVDTimeout, maxCVDTimeout),
	}
	if l.String("CVD_URL", "") != "" {
		cfg.CVD.URL = l.URL("CVD_URL", "")
	}

	problems = loadContact(&cfg, l, getenv, problems)

	if err := errors.Join(append(problems, l.Err())...); err != nil {
		return Config{}, fmt.Errorf("apiconfig: %w", err)
	}
	return cfg, nil
}

// loadContact reads the contact form's addresses, SMTP server and keys into
// cfg and appends every problem to problems.
func loadContact(cfg *Config, l *envconf.Loader, getenv func(string) string, problems []error) []error {
	var err error
	// CONTACT_TO is the operator's own address, so it has no default. A value
	// of only whitespace counts as unset, and no error quotes the value.
	if to := strings.TrimSpace(l.String("CONTACT_TO", "")); to == "" {
		problems = appendNamed(problems, "CONTACT_TO", errContactToRequired)
	} else {
		cfg.Contact.To, err = mail.ParseAddress(to)
		problems = appendNamed(problems, "CONTACT_TO", err)
	}
	cfg.Contact.From, err = mail.ParseAddress(l.String("CONTACT_FROM", DefaultContactFrom))
	problems = appendNamed(problems, "CONTACT_FROM", err)

	// SMTP_HOST unset is the mail switched off, not a mistake: govue's
	// mail.LoadConfig requires the host, so it runs only when one is set. Its
	// own errors name the variable at fault and never a value.
	if strings.TrimSpace(getenv(govuemail.EnvHost)) != "" {
		smtp, err := govuemail.LoadConfig(getenv)
		if err != nil {
			problems = append(problems, err)
		} else {
			// The EHLO name is the site's own host name, not govue's
			// "localhost" default.
			if cfg.SiteURL != nil {
				smtp.HeloName = cfg.SiteURL.Hostname()
			}
			cfg.Contact.SMTP = &smtp
		}
	}

	key, err := decodeKey(l.SecretOrFile("CHALLENGE_KEY"))
	problems = appendNamed(problems, "CHALLENGE_KEY", err)
	cfg.Contact.ChallengeKey = key
	previous, err := decodeKey(l.SecretOrFile("CHALLENGE_KEY_PREVIOUS"))
	problems = appendNamed(problems, "CHALLENGE_KEY_PREVIOUS", err)
	cfg.Contact.ChallengeKeyPrevious = previous
	if len(previous) > 0 && len(key) == 0 {
		// pow signs every fresh challenge with its first key. A deployment
		// with only the previous key would have the retired key issue
		// challenges again.
		problems = appendNamed(problems, "CHALLENGE_KEY_PREVIOUS", errPreviousWithoutKey)
	}
	return problems
}

var errContactToRequired = errors.New("is required: it is the recipient of every contact mail and has no default")

var errPreviousWithoutKey = errors.New("must not be set without CHALLENGE_KEY, which would then be the one issuing")

// appendNamed adds err to problems, naming the variable it came from.
func appendNamed(problems []error, name string, err error) []error {
	if err == nil {
		return problems
	}
	return append(problems, fmt.Errorf("%s: %w", name, err))
}

// decodeKey decodes raw as hex and checks its length. An empty raw means the
// key is not configured: that is no problem here, the contact routes then
// answer 503 not_configured. The error never carries the value: hex's own
// error names the offending byte.
func decodeKey(raw string) ([]byte, error) {
	if raw == "" {
		return nil, nil //nolint:nilnil // empty means "not configured", the caller decides
	}
	key, err := hex.DecodeString(raw)
	if err != nil {
		return nil, errKeyNotHex
	}
	if len(key) < pow.MinKeyLen {
		return nil, fmt.Errorf("%w: %d bytes decoded, at least %d are required", errKeyTooShort, len(key), pow.MinKeyLen)
	}
	return key, nil
}

var (
	errKeyNotHex   = errors.New("must be hex encoded")
	errKeyTooShort = errors.New("too short")
)
