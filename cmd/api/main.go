// Command api is the API of ostendorf.dev. Its public listener serves the cv
// data under /api/cv/{lang}, read from cvd at runtime (ADR 0001), the two
// stateless contact form routes under /api/v1/contact, and answers every
// other path with govue's JSON 404. A second, metrics
// listener serves /healthz, /readyz and /metrics, reached only from inside
// the cluster. The pages are served by cmd/frontend, a separate image, and
// the Ingress routes /api here.
package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/ostendorf-cloud/govue/httpserver"
	"github.com/ostendorf-cloud/govue/logging"

	"github.com/ostendorf-cloud/ostendorf.dev/cmd/api/internal/content"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := apiconfig.Load(os.Getenv)
	if err != nil {
		return err
	}
	logger := logging.New(os.Stdout, cfg.LogLevel)
	// The store reads cvd on a request, never at start, so a down cvd does
	// not stop the API or fail its readiness. Without CVD_URL the store has
	// no source and the cv route answers 503 not_configured.
	docs, err := content.FromConfig(cfg.CVD, nil, logger)
	if err != nil {
		return err
	}
	if cfg.CVD.URL == nil {
		logger.Info("cvd is not configured, the cv route answers 503")
	}
	// govue's contact handlers log one warning at construction when the key
	// or the mail server is missing, and the routes then answer 503.
	a, err := newApp(cfg, logger, docs)
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	return httpserver.RunMetrics(ctx, httpserver.Config{
		Addr:    cfg.Addr,
		Handler: a.handler,
		Logger:  logger,
		// Failing the readiness probe before the drain delay starts is what
		// lets a load balancer stop sending new requests before the server
		// stops accepting connections at all. It runs once, for both
		// listeners.
		BeforeShutdown: a.health.Drain,
	}, httpserver.MetricsConfig{
		Addr:    cfg.MetricsAddr,
		Handler: a.metrics,
	})
}
