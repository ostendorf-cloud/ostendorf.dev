package main

import (
	"context"
	"fmt"
	"html"
	"io/fs"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/ostendorf-cloud/govue/analytics"
	"github.com/ostendorf-cloud/govue/api"
	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/frontend"
	"github.com/ostendorf-cloud/govue/language"
	"github.com/ostendorf-cloud/govue/middleware"
	"github.com/ostendorf-cloud/govue/operator"
	"github.com/ostendorf-cloud/govue/ratelimit"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/frontendconfig"
)

// The browser bar colours, the two ends of the theme's --color-bg in
// web/src/theme/ostendorf-dev.css: light first, dark second. govue writes
// one theme-color tag per mode from them; site_test.go reads both back out
// of the theme, so they cannot drift.
const (
	themeColorLight = "#c8d2dd"
	themeColorDark  = "#02060d"
)

// operatorPlaceholder is the content of the operator meta tag in every
// prerendered page, web/scripts/prerender.ts writes it. newServer replaces it
// with the operator as escaped JSON, and web/src/legal/operator.ts reads it
// back. The two files must agree on this token.
const operatorPlaceholder = "__OSTENDORF_DEV_OPERATOR__"

// operatorFiles lists every prerendered page of the build: each HTML file
// under a language directory. Every one carries the placeholder, so the
// client side navigation finds the operator on whichever page it started.
func operatorFiles(build fs.FS) ([]string, error) {
	var files []string
	for _, code := range languages {
		err := fs.WalkDir(build, code, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if !d.IsDir() && strings.HasSuffix(p, ".html") {
				files = append(files, p)
			}
			return nil
		})
		if err != nil {
			return nil, fmt.Errorf("list the %s pages: %w", code, err)
		}
	}
	return files, nil
}

// maxRateLimitKeys bounds the client addresses the page rate limiter
// tracks, the bound govue's own example applies.
const maxRateLimitKeys = 100_000

// languages are the site's two, English first as the default: govue's own
// default is German, so the site names it. web/src/lib/language.ts holds the
// same two and the same default.
var languages = []string{"en", "de"}

// options are what a test replaces: the client that reaches Umami and the
// transport that reaches the API in development.
type options struct {
	umamiHTTP       *http.Client
	devAPITransport http.RoundTripper
}

// newServer builds govue's frontend server from the build and cfg. It counts
// page views when Umami is configured and forwards /api/ to the API
// container only with the development switch, FRONTEND_DEV_API_PROXY. The
// pages, the sitemap and robots.txt carry the origin the build was made
// with. cfg.SiteURL only names the host page views are reported under.
func newServer(cfg frontendconfig.Config, build fs.FS, logger *slog.Logger, o options) (*frontend.Server, error) {
	// The operator reaches every page as escaped JSON in a meta tag, so the
	// image holds no operator and serves any. Inject refuses an invalid
	// operator and a page without the placeholder, so a build that lost the
	// tag fails the start instead of serving an imprint without a name.
	files, err := operatorFiles(build)
	if err != nil {
		return nil, fmt.Errorf("frontend: operator: %w", err)
	}
	build, err = cfg.Operator.Inject(build, operatorPlaceholder, files...)
	if err != nil {
		return nil, fmt.Errorf("frontend: %w", err)
	}

	resolver := clientip.NewResolver(cfg.TrustedProxies)

	security := middleware.DefaultSecurity()
	if cfg.AllowPlainHTTP {
		// A browser that reached this service over plain HTTP must never
		// be told to upgrade every future visit to HTTPS.
		security.HSTS = 0
	}

	rateLimit, err := middleware.NewRateLimit(middleware.RateLimitConfig{
		Limiter:  ratelimit.New(cfg.RateLimitBurst, cfg.RateLimitPer, maxRateLimitKeys),
		ClientIP: resolver,
		Respond:  pageRateLimitRespond(cfg.Operator),
	})
	if err != nil {
		return nil, fmt.Errorf("frontend: rate limit: %w", err)
	}

	// The whole client address is never sent: FullIP stays off, so govue
	// masks it. frontend registers the drop counter and closes the client.
	views, err := analytics.New(cfg.Umami, analytics.Options{
		Hostname:   cfg.SiteURL.Hostname(),
		Logger:     logger,
		HTTPClient: o.umamiHTTP,
		ClientIP:   resolver,
	})
	if err != nil {
		return nil, fmt.Errorf("frontend: analytics: %w", err)
	}
	logger.Info("page view counting", "enabled", views.Enabled())
	if views.Enabled() && len(cfg.TrustedProxies) == 0 {
		logger.Warn("page view counting is on but TRUSTED_PROXIES is empty: behind a proxy no view is counted")
	}

	s, err := frontend.New(frontend.Config{
		Build:          build,
		Language:       language.Config{Languages: languages, Default: languages[0]},
		ThemeColor:     themeColorLight,
		ThemeColorDark: themeColorDark,
		Security:       &security,
		ClientIP:       resolver,
		RateLimit:      rateLimit,
		Analytics:      views,
		Logger:         logger,

		Development:     cfg.Development(),
		DevAPIProxy:     cfg.DevAPIProxy,
		DevAPITransport: o.devAPITransport,
	})
	if err != nil {
		// Nothing was served, so nothing is queued.
		_ = views.Close(context.Background())
		return nil, fmt.Errorf("frontend: %w", err)
	}
	return s, nil
}

// tooManyText is the text of the page a rate limited visitor sees, in the
// page's language, with the address of the operator. The address is escaped
// for HTML, so a value with markup in it cannot break the page.
func tooManyText(locale, email string) string {
	email = html.EscapeString(email)
	if locale == "de" {
		return "Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es später noch einmal " +
			"oder schreiben Sie mir an " + email + "."
	}
	return "Too many requests in a short time. Please try again later or write to me at " + email + "."
}

// pageRateLimitRespond answers a rate limited page request with a small
// HTML page in the language of its path, or of Accept-Language at /. Any
// other path, an asset for instance, keeps govue's JSON answer. The page
// names the operator's address, so the contact is never written here.
func pageRateLimitRespond(op operator.Operator) func(http.ResponseWriter, *http.Request, time.Duration) {
	return func(w http.ResponseWriter, r *http.Request, wait time.Duration) {
		locale, ok := pathLocale(r.URL.Path)
		if !ok && r.URL.Path == "/" {
			// No match, or no header at all, is the site default.
			locale, ok = language.Negotiate(r.Header.Get("Accept-Language"), languages)
			if !ok {
				locale = languages[0]
			}
			ok = true
		}
		if !ok {
			api.WriteError(w, r, api.TooManyRequests(wait))
			return
		}
		text := tooManyText(locale, op.Email)
		seconds := max(int(wait.Seconds()), 1)
		h := w.Header()
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Retry-After", strconv.Itoa(seconds))
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = fmt.Fprintf(w, "<!doctype html><html lang=%q><meta charset=\"utf-8\"><title>%s</title><p>%s</p>",
			locale, text, text)
	}
}

// pathLocale is the language of a path that starts with one, /de or /de/...
func pathLocale(path string) (string, bool) {
	for _, code := range languages {
		if path == "/"+code || strings.HasPrefix(path, "/"+code+"/") {
			return code, true
		}
	}
	return "", false
}
