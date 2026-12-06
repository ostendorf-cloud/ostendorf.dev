package main

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/ostendorf-cloud/govue/api"
	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/health"
	"github.com/ostendorf-cloud/govue/mail"
	"github.com/ostendorf-cloud/govue/metrics"
	"github.com/ostendorf-cloud/govue/middleware"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

// app is the API: the public handler, the metrics handler and the readiness
// registry main drains before shutdown.
type app struct {
	handler http.Handler
	metrics http.Handler
	health  *health.Registry
}

// appOption replaces a seam of newApp, for a test.
type appOption func(*contactOptions)

// withMailSender replaces the SMTP sender of the contact form.
func withMailSender(s mail.Sender) appOption {
	return func(o *contactOptions) { o.sender = s }
}

// withClock replaces the clock of the contact form.
func withClock(now func() time.Time) appOption {
	return func(o *contactOptions) { o.now = now }
}

// newApp builds both handlers from cfg. The chains follow govue's example:
// the public one is Recover, RequestID, the security headers, the metrics and
// the access log around the mux, the metrics one only Recover and RequestID.
// The cv data under /api/cv is public and read only, docs supplies it. The
// two contact routes sit behind the general rate limit. There is no session,
// no cookie and no CSRF token: the contact form is stateless.
func newApp(cfg apiconfig.Config, logger *slog.Logger, docs documentSource, opts ...appOption) (*app, error) {
	resolver := clientip.NewResolver(cfg.TrustedProxies)

	var contactOpts contactOptions
	for _, opt := range opts {
		opt(&contactOpts)
	}

	registry := metrics.NewRegistry()
	httpMetrics := metrics.NewHTTP(registry)

	security := middleware.DefaultSecurity()
	if cfg.AllowPlainHTTP {
		// A browser that reached this service over plain HTTP must never
		// be told to upgrade every future visit to HTTPS.
		security.HSTS = 0
	}
	accessLog := middleware.AccessLog{ClientIP: resolver}

	// Every path but the cv route is a JSON 404: under /api an unknown
	// route, and any other path one the Ingress never sends here.
	mux := http.NewServeMux()
	mux.Handle("/", api.NotFoundHandler())
	registerCV(mux, docs)
	handlers, err := contactHandlers(cfg, logger, resolver, registry, contactOpts)
	if err != nil {
		return nil, err
	}
	if err := registerContact(mux, handlers, cfg, resolver); err != nil {
		return nil, err
	}

	h := health.New()
	metricsMux := http.NewServeMux()
	h.Handle(metricsMux)
	metricsMux.Handle("GET /metrics", metrics.Handler(registry))

	return &app{
		health: h,
		handler: middleware.Chain(mux,
			middleware.Recover(logger),
			middleware.RequestID(logger),
			security.Middleware,
			httpMetrics.Middleware,
			accessLog.Middleware,
		),
		metrics: middleware.Chain(metricsMux,
			middleware.Recover(logger),
			middleware.RequestID(logger),
		),
	}, nil
}
