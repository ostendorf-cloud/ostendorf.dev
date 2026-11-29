// Package apiconfig loads and validates the API image's environment once,
// in cmd/api's main, aggregating every problem into one error. The API holds
// no secret: it reads cvd without a token, so no variable here is a key, a
// token or a password.
package apiconfig

import (
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"net/url"
	"time"

	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/envconf"
	"github.com/ostendorf-cloud/govue/logging"
)

const (
	// DefaultCVDCacheTTL is how long a copy of the cv document counts as
	// fresh when CVD_CACHE_TTL is unset.
	DefaultCVDCacheTTL = 5 * time.Minute
	// DefaultCVDTimeout bounds one call to cvd when CVD_TIMEOUT is unset.
	DefaultCVDTimeout = 5 * time.Second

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

// Config is every setting the API reads from the environment.
type Config struct {
	// Addr is the public HTTP listener's address.
	Addr string
	// AdminAddr is the admin listener's address: /healthz, /readyz and
	// /metrics, reached only from inside the cluster, never through the
	// chart's own Ingress.
	AdminAddr string
	LogLevel  slog.Level
	// TrustedProxies are the reverse proxies whose X-Forwarded-For header is
	// believed when resolving a client's address for the access log. Empty
	// trusts nothing, so a client behind a proxy then logs as the proxy.
	TrustedProxies []netip.Prefix
	// AllowPlainHTTP drops the Strict-Transport-Security header, for a plain
	// HTTP development run.
	AllowPlainHTTP bool
	// CVD is the connection to cvd, from which the API serves the cv data.
	CVD CVD
}

// Load reads every setting through envconf, so a misconfigured deployment
// reports every mistake on the first start instead of one per restart.
func Load(getenv func(string) string) (Config, error) {
	l := envconf.New(getenv)

	cfg := Config{
		Addr:           l.String("ADDR", ":8080"),
		AdminAddr:      l.String("ADMIN_ADDR", ":8081"),
		AllowPlainHTTP: l.Bool("ALLOW_PLAIN_HTTP", false),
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

	if err := errors.Join(append(problems, l.Err())...); err != nil {
		return Config{}, fmt.Errorf("apiconfig: %w", err)
	}
	return cfg, nil
}
