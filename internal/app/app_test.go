// SPDX-License-Identifier: Apache-2.0

package app_test

import (
	"context"
	"io"
	"log/slog"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/app"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/config"
)

func listen(t *testing.T) net.Listener {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	return ln
}

func get(t *testing.T, url string) int {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode
}

func TestServeStartsAndStopsCleanlyWithoutContactSettings(t *testing.T) {
	t.Parallel()
	cfg, err := config.Load(func(name string) string {
		if name == config.Prefix+"SITE_URL" {
			return "https://ostendorf.example"
		}
		return ""
	})
	if err != nil {
		t.Fatal(err)
	}
	a, err := app.New(cfg, slog.New(slog.DiscardHandler))
	if err != nil {
		t.Fatal(err)
	}
	ln, metricsLn := listen(t), listen(t)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- a.Serve(ctx, ln, metricsLn) }()

	if got := get(t, "http://"+ln.Addr().String()+"/healthz"); got != http.StatusOK {
		t.Fatalf("healthz = %d", got)
	}
	if got := get(t, "http://"+ln.Addr().String()+"/readyz"); got != http.StatusOK {
		t.Fatalf("readyz = %d", got)
	}
	if got := get(t, "http://"+metricsLn.Addr().String()+"/metrics"); got != http.StatusOK {
		t.Fatalf("metrics = %d", got)
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("Serve = %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the server did not stop")
	}
}
