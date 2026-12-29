// SPDX-License-Identifier: Apache-2.0

// Command api is the API of ostendorf.dev: site data from cvd and the contact form.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/spf13/cobra"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/app"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/config"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/httpserver"
)

// Set by the linker: -ldflags "-X main.version=1.2.3 -X main.revision=abc123".
var (
	version  = "dev"
	revision = ""
)

const name = "ostendorf-dev-api"

func versionText() string {
	text := name + " " + version
	if revision != "" {
		text += " (" + revision + ")"
	}
	return text
}

func main() {
	if err := newRoot().Execute(); err != nil {
		os.Exit(1)
	}
}

func newRoot() *cobra.Command {
	root := &cobra.Command{
		Use:           name,
		Short:         "The API of ostendorf.dev",
		SilenceUsage:  true,
		SilenceErrors: false,
		Version:       version,
	}
	root.SetVersionTemplate(versionText() + "\n")
	root.AddCommand(serveCommand(), versionCommand(), healthcheckCommand())
	return root
}

func versionCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "version",
		Short: "Print the version",
		Args:  cobra.NoArgs,
		Run: func(cmd *cobra.Command, _ []string) {
			_, _ = fmt.Fprintln(cmd.OutOrStdout(), versionText())
		},
	}
}

func serveCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "serve",
		Short: "Serve the API until SIGTERM or SIGINT",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg, err := config.Load(os.Getenv)
			if err != nil {
				return fmt.Errorf("configuration:\n%w", err)
			}
			logger := slog.New(httpserver.ContextHandler{
				Handler: slog.NewJSONHandler(cmd.OutOrStdout(), &slog.HandlerOptions{Level: cfg.LogLevel}),
			}).With("service", name, "version", version)
			a, err := app.New(cfg, logger)
			if err != nil {
				return err
			}
			ctx, stop := signal.NotifyContext(cmd.Context(), syscall.SIGTERM, os.Interrupt)
			defer stop()
			return a.Run(ctx)
		},
	}
}

// healthcheckCommand asks the running server for /healthz, for an image that
// has no shell and no curl.
func healthcheckCommand() *cobra.Command {
	return &cobra.Command{
		Use:   "healthcheck",
		Short: "Request /healthz of the server on LISTEN_ADDR and exit 0 when it answers",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			addr := os.Getenv(config.Prefix + "LISTEN_ADDR")
			if strings.TrimSpace(addr) == "" {
				addr = config.DefaultListenAddr
			}
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return fmt.Errorf("the listen address is not host:port")
			}
			if host == "" || host == "0.0.0.0" || host == "::" {
				host = "127.0.0.1"
			}
			ctx, cancel := context.WithTimeout(cmd.Context(), 3*time.Second)
			defer cancel()
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+net.JoinHostPort(host, port)+"/healthz", nil) //nolint:gosec // The address is the own listen address of this process.
			if err != nil {
				return err
			}
			resp, err := http.DefaultClient.Do(req) //nolint:gosec // The address is the own listen address of this process.
			if err != nil {
				return fmt.Errorf("the server does not answer")
			}
			defer func() { _ = resp.Body.Close() }()
			if resp.StatusCode != http.StatusOK {
				return fmt.Errorf("the server answered %d", resp.StatusCode)
			}
			return nil
		},
	}
}
