package content

import (
	"fmt"
	"log/slog"
	"net/http"

	"github.com/ostendorf-cloud/cv/client"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

// FromConfig builds the Store over one cv client per language. httpClient is
// the client the calls go through: nil means the cv client's default, a test
// passes a fake transport.
//
// The address is optional. A nil URL builds a Store with no source: it never
// calls out and every Get returns ErrNotConfigured. apiconfig.Load already
// rejects a malformed address.
func FromConfig(cfg apiconfig.CVD, httpClient *http.Client, logger *slog.Logger) (*Store, error) {
	if cfg.URL == nil {
		return New(Options{Logger: logger}), nil
	}

	opts := Options{
		TTL:     cfg.CacheTTL,
		Timeout: cfg.Timeout,
		Logger:  logger,
		Sources: make(map[string]Source, 2),
	}
	for _, lang := range []string{LangDE, LangEN} {
		clientOpts := []client.Option{
			client.WithBaseURL(cfg.URL.String()),
			client.WithLanguage(lang),
			client.WithTimeout(cfg.Timeout),
		}
		if httpClient != nil {
			clientOpts = append(clientOpts, client.WithHTTPClient(httpClient))
		}
		c, err := client.New(clientOpts...)
		if err != nil {
			return nil, fmt.Errorf("content: build the %s client: %w", lang, err)
		}
		opts.Sources[lang] = c
	}
	return New(opts), nil
}
