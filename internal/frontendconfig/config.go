// Package frontendconfig loads and validates the frontend image's
// configuration from the environment, once, in cmd/frontend's main. Every
// problem is collected and returned together. The frontend holds no secret:
// no variable here has a _FILE twin, and none is a key or a password. The
// OPERATOR_ variables are public imprint data, required and checked by
// govue's operator package.
package frontendconfig

import (
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"net/url"
	"os"
	"time"

	"github.com/ostendorf-cloud/govue/analytics"
	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/envconf"
	"github.com/ostendorf-cloud/govue/logging"
	"github.com/ostendorf-cloud/govue/operator"
)

// Defaults applied to a field left unset in the environment, the same as
// the API's for the variables both images read.
const (
	DefaultListenAddr        = ":8080"
	DefaultMetricsListenAddr = ":9090"
	DefaultSiteURL           = "https://ostendorf.dev"
	DefaultLogLevel          = "info"
	DefaultRateLimitBurst    = 120
	DefaultRateLimitPer      = time.Minute
)

// EnvDevAPIProxy is the development switch: the URL of the API container
// govue's frontend forwards /api/ to, so a compose stack has one browser
// origin as the Ingress gives production. Set, it also turns on govue's
// Config.Development, which allows the proxy at all. The Helm chart never
// sets it.
const EnvDevAPIProxy = "FRONTEND_DEV_API_PROXY"

// Config is the frontend image's whole configuration.
type Config struct {
	ListenAddr string
	// MetricsListenAddr serves health, readiness and metrics, never the
	// pages; govue's frontend refuses an empty one.
	MetricsListenAddr string
	// SiteURL is the site's public origin. The pages, the sitemap and
	// robots.txt carry the origin the build was made with (VITE_SITE_URL),
	// so this value only names the host page views are reported under.
	SiteURL  *url.URL
	LogLevel slog.Level

	// TrustedProxies are the TCP peers whose X-Forwarded-For entry clientip
	// trusts, for the access log and the rate limit.
	TrustedProxies []netip.Prefix

	// RateLimitBurst and RateLimitPer bound how many requests one client
	// address may make in a row before it has to wait.
	RateLimitBurst int
	RateLimitPer   time.Duration

	// AllowPlainHTTP drops the Strict-Transport-Security header, for a
	// plain HTTP development run.
	AllowPlainHTTP bool

	// Umami is the connection to Umami, the zero value when page view
	// counting is off. It is on only when UMAMI_URL and UMAMI_WEBSITE_ID are
	// both set, and a half set pair is an error. Neither is a secret: the id
	// is public in Umami's own script snippet and the URL names an endpoint.
	Umami analytics.Config

	// DevAPIProxy is FRONTEND_DEV_API_PROXY, empty in production. Only a
	// development stack sets it; see EnvDevAPIProxy.
	DevAPIProxy string

	// Operator is the person the imprint and the privacy text name, read from
	// the OPERATOR_ variables. No operator fact lives in the repository, so
	// a missing or placeholder value refuses the start. The type prints as a
	// fixed text, so a stray log of the Config shows no value.
	Operator operator.Operator
}

// Development reports whether the development switch is set. It is true
// exactly when FRONTEND_DEV_API_PROXY is set, never from another variable.
func (c Config) Development() bool {
	return c.DevAPIProxy != ""
}

// Load reads every setting through getenv and validates the result. A nil
// getenv reads the real process environment.
func Load(getenv func(string) string) (Config, error) {
	if getenv == nil {
		getenv = os.Getenv
	}
	loader := envconf.New(getenv)

	cfg := Config{
		ListenAddr:        loader.String("ADDR", DefaultListenAddr),
		MetricsListenAddr: loader.String("METRICS_ADDR", DefaultMetricsListenAddr),
		SiteURL:           loader.URL("SITE_URL", DefaultSiteURL),
		RateLimitBurst:    loader.Int("RATE_LIMIT_BURST", DefaultRateLimitBurst, 1, 100_000),
		RateLimitPer:      loader.Duration("RATE_LIMIT_PER", DefaultRateLimitPer, time.Second, time.Hour),
		AllowPlainHTTP:    loader.Bool("ALLOW_PLAIN_HTTP", false),
		DevAPIProxy:       loader.String(EnvDevAPIProxy, ""),
	}

	var problems []error
	fail := func(err error) {
		if err != nil {
			problems = append(problems, err)
		}
	}

	level, err := logging.Level(loader.String("LOG_LEVEL", DefaultLogLevel))
	fail(wrap("LOG_LEVEL", err))
	cfg.LogLevel = level

	prefixes, err := clientip.ParseCIDRs(getenv("TRUSTED_PROXIES"))
	fail(wrap("TRUSTED_PROXIES", err))
	cfg.TrustedProxies = prefixes

	// LoadConfig reports every problem with the UMAMI_ variables at once.
	cfg.Umami, err = analytics.LoadConfig(getenv)
	fail(err)

	// Load reports every refused OPERATOR_ variable at once, by name and
	// never by value.
	cfg.Operator, err = operator.Load(getenv)
	fail(err)

	if err := errors.Join(append(problems, loader.Err())...); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// wrap names the variable a problem came from, or returns nil.
func wrap(name string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("frontendconfig: %s: %w", name, err)
}
