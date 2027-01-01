// SPDX-License-Identifier: Apache-2.0

// Package app wires the configuration, the site data reader, the contact form
// and the HTTP servers into a process.
package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/ostendorf-cloud/cv"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/clientip"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/config"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/httpserver"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/mail"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/pow"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/ratelimit"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

// ShutdownTimeout is how long running requests get after SIGTERM.
const ShutdownTimeout = 20 * time.Second

// maxLimiterKeys bounds the keys of the per client limiters.
const maxLimiterKeys = 100_000

// App is the API process.
type App struct {
	cfg     config.Config
	logger  *slog.Logger
	handler http.Handler
	metrics *httpserver.Metrics
	data    *sitedata.Store
}

// New builds the handler from cfg. Missing contact or cvd settings are not an
// error: unconfigured routes answer not_configured and the log notes what is off.
func New(cfg config.Config, logger *slog.Logger) (*App, error) {
	var powService *pow.Service
	if keys := cfg.Keys(); keys != nil {
		var err error
		powService, err = pow.New(pow.Config{Audience: cfg.SiteURL.Hostname(), Keys: keys})
		if err != nil {
			return nil, fmt.Errorf("proof of work: %w", err)
		}
	}
	var sender mail.Sender
	if cfg.SMTP.Host != "" {
		smtp, err := mail.NewSMTP(cfg.SMTP)
		if err != nil {
			return nil, fmt.Errorf("smtp: %w", err)
		}
		sender = smtp
	}
	metrics := httpserver.NewMetrics()
	var dataStore *sitedata.Store
	if cfg.CVDEnabled() {
		reader, err := cv.NewReader(cv.Config{
			BaseURL:         cfg.CVDURL,
			TokenFile:       cfg.CVDTokenFile,
			RefreshInterval: cfg.CVDRefreshInterval,
		})
		if err != nil {
			return nil, fmt.Errorf("cvd reader: %w", err)
		}
		dataStore = sitedata.NewStore(reader, cfg.CVDRefreshInterval, logger, metrics)
	}
	svc, err := contact.New(contact.Config{
		PoW: powService, Sender: sender, From: cfg.ContactFrom, To: cfg.ContactTo, Origin: cfg.Origin(),
		ChallengeLimiter: ratelimit.New(cfg.Limits.Challenge.Burst, cfg.Limits.Challenge.Per, maxLimiterKeys),
		SubmitLimiter:    ratelimit.New(cfg.Limits.Submit.Burst, cfg.Limits.Submit.Per, maxLimiterKeys),
		MailLimiter:      ratelimit.New(cfg.Limits.Mail.Burst, cfg.Limits.Mail.Per, 1),
		ClientIP:         clientip.NewResolver(cfg.TrustedProxies),
		Logger:           logger,
		Metrics:          metrics,
	})
	if err != nil {
		return nil, err
	}
	if missing := cfg.Missing(); len(missing) > 0 {
		if cfg.ContactPartial() {
			logger.Warn("contact form is off: both routes answer not_configured", "missing", strings.Join(missing, ","))
		} else {
			logger.Info("contact form is off: both routes answer not_configured", "missing", strings.Join(missing, ","))
		}
	}
	var dataProvider httpserver.DataProvider
	if dataStore != nil {
		dataProvider = dataStore
	}
	handler, err := httpserver.New(httpserver.Options{
		Contact: svc, Data: dataProvider, CrossOrigin: cfg.CrossOrigin(), Logger: logger, Metrics: metrics,
	})
	if err != nil {
		return nil, err
	}
	return &App{cfg: cfg, logger: logger, handler: handler, metrics: metrics, data: dataStore}, nil
}

// Handler returns the handler of the API.
func (a *App) Handler() http.Handler { return a.handler }

// Run listens on the addresses of the configuration and serves until ctx ends.
func (a *App) Run(ctx context.Context) error {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", a.cfg.ListenAddr)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	var metricsLn net.Listener
	if a.cfg.MetricsAddr != "" {
		if metricsLn, err = lc.Listen(ctx, "tcp", a.cfg.MetricsAddr); err != nil {
			_ = ln.Close()
			return fmt.Errorf("listen for metrics: %w", err)
		}
	}
	return a.Serve(ctx, ln, metricsLn)
}

// Serve serves on ln, and the metrics on metricsLn when it is not nil, until
// ctx ends. It then stops accepting and gives running requests
// [ShutdownTimeout]. A clean stop returns nil.
func (a *App) Serve(ctx context.Context, ln, metricsLn net.Listener) error {
	servers := []*http.Server{httpserver.NewServer(ln.Addr().String(), a.handler)}
	listeners := []net.Listener{ln}
	if metricsLn != nil {
		mux := http.NewServeMux()
		mux.Handle("GET /metrics", a.metrics.Handler())
		servers = append(servers, httpserver.NewServer(metricsLn.Addr().String(), mux))
		listeners = append(listeners, metricsLn)
	}
	errs := make(chan error, len(servers))
	for i, srv := range servers {
		go func() {
			if err := srv.Serve(listeners[i]); err != nil && !errors.Is(err, http.ErrServerClosed) {
				errs <- err
				return
			}
			errs <- nil
		}()
	}
	refreshCtx, stopRefresh := context.WithCancel(ctx)
	defer stopRefresh()
	var refreshWG sync.WaitGroup
	if a.data != nil {
		refreshWG.Go(func() { a.data.Run(refreshCtx) })
	}

	a.logger.InfoContext(ctx, "listening", "addr", ln.Addr().String(), "contact", a.cfg.ContactEnabled(), "cvd", a.cfg.CVDEnabled())

	var failure error
	select {
	case <-ctx.Done():
	case failure = <-errs:
	}
	a.logger.InfoContext(context.WithoutCancel(ctx), "shutting down")
	stopRefresh()
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ShutdownTimeout)
	defer cancel()
	for _, srv := range servers {
		if err := srv.Shutdown(shutdownCtx); err != nil && failure == nil {
			failure = err
		}
	}
	refreshWG.Wait()
	return failure
}
