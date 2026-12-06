package apiconfig

import (
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"
)

// testCVDURL is the CVD_URL the cases that need a cvd set.
const testCVDURL = "https://cvd.example.test"

// testContactTo is the CONTACT_TO of every case that is not about it. The API
// refuses to start without one and has no default.
const testContactTo = "inbox@example.org"

// env builds a getenv function over a fixed map. A key absent from the map
// behaves like an unset environment variable, except CONTACT_TO: it is
// required, so it reads testContactTo unless the map names it. Cases about
// a missing CONTACT_TO use rawEnv.
func env(values map[string]string) func(string) string {
	return func(key string) string {
		if v, ok := values[key]; ok {
			return v
		}
		if key == "CONTACT_TO" {
			return testContactTo
		}
		return ""
	}
}

// rawEnv builds a getenv function over a fixed map and adds nothing.
func rawEnv(values map[string]string) func(string) string {
	return func(key string) string {
		return values[key]
	}
}

func TestLoadAppliesDefaultsWhenEverythingIsUnset(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.Addr != ":8080" {
		t.Errorf("Addr = %q, want %q", cfg.Addr, ":8080")
	}
	if cfg.MetricsAddr != ":9090" {
		t.Errorf("MetricsAddr = %q, want %q", cfg.MetricsAddr, ":9090")
	}
	if cfg.LogLevel != slog.LevelInfo {
		t.Errorf("LogLevel = %v, want %v", cfg.LogLevel, slog.LevelInfo)
	}
	if cfg.AllowPlainHTTP {
		t.Error("AllowPlainHTTP is on by default")
	}
	if len(cfg.TrustedProxies) != 0 {
		t.Errorf("TrustedProxies = %v, want none", cfg.TrustedProxies)
	}
	if cfg.CVD.URL != nil {
		t.Errorf("CVD.URL = %v, want nil: cvd is optional and has no default", cfg.CVD.URL)
	}
	if cfg.CVD.CacheTTL != DefaultCVDCacheTTL {
		t.Errorf("CVD.CacheTTL = %v, want %v", cfg.CVD.CacheTTL, DefaultCVDCacheTTL)
	}
	if cfg.CVD.Timeout != DefaultCVDTimeout {
		t.Errorf("CVD.Timeout = %v, want %v", cfg.CVD.Timeout, DefaultCVDTimeout)
	}
}

func TestLoadOverridesEachVariable(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name  string
		env   map[string]string
		check func(t *testing.T, cfg Config)
	}{
		{
			name: "ADDR",
			env:  map[string]string{"ADDR": ":9090"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.Addr != ":9090" {
					t.Errorf("Addr = %q, want %q", cfg.Addr, ":9090")
				}
			},
		},
		{
			name: "METRICS_ADDR",
			env:  map[string]string{"METRICS_ADDR": ":9091"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.MetricsAddr != ":9091" {
					t.Errorf("MetricsAddr = %q, want %q", cfg.MetricsAddr, ":9091")
				}
			},
		},
		{
			name: "ALLOW_PLAIN_HTTP",
			env:  map[string]string{"ALLOW_PLAIN_HTTP": "true"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if !cfg.AllowPlainHTTP {
					t.Error("AllowPlainHTTP = false, want true")
				}
			},
		},
		{
			name: "LOG_LEVEL",
			env:  map[string]string{"LOG_LEVEL": "debug"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.LogLevel != slog.LevelDebug {
					t.Errorf("LogLevel = %v, want %v", cfg.LogLevel, slog.LevelDebug)
				}
			},
		},
		{
			name: "TRUSTED_PROXIES",
			env:  map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8, 192.0.2.1"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if len(cfg.TrustedProxies) != 2 {
					t.Errorf("TrustedProxies = %v, want two", cfg.TrustedProxies)
				}
			},
		},
		{
			name: "CVD_URL",
			env:  map[string]string{"CVD_URL": testCVDURL},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.CVD.URL == nil || cfg.CVD.URL.String() != testCVDURL {
					t.Errorf("CVD.URL = %v, want %s", cfg.CVD.URL, testCVDURL)
				}
			},
		},
		{
			name: "CVD_URL drops a trailing slash",
			env:  map[string]string{"CVD_URL": "https://cvd.example.test/"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if got := cfg.CVD.URL.String(); got != testCVDURL {
					t.Errorf("CVD.URL = %q, want %q", got, testCVDURL)
				}
			},
		},
		{
			name: "CVD_CACHE_TTL",
			env:  map[string]string{"CVD_CACHE_TTL": "90s"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.CVD.CacheTTL != 90*time.Second {
					t.Errorf("CVD.CacheTTL = %v, want 90s", cfg.CVD.CacheTTL)
				}
			},
		},
		{
			name: "CVD_TIMEOUT",
			env:  map[string]string{"CVD_TIMEOUT": "2s"},
			check: func(t *testing.T, cfg Config) {
				t.Helper()
				if cfg.CVD.Timeout != 2*time.Second {
					t.Errorf("CVD.Timeout = %v, want 2s", cfg.CVD.Timeout)
				}
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg, err := Load(env(tc.env))
			if err != nil {
				t.Fatalf("Load() error = %v, want nil", err)
			}
			tc.check(t, cfg)
		})
	}
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		env  map[string]string
	}{
		{name: "log level", env: map[string]string{"LOG_LEVEL": "verbose"}},
		{name: "proxy list", env: map[string]string{"TRUSTED_PROXIES": "not-a-cidr"}},
		{name: "plain http flag", env: map[string]string{"ALLOW_PLAIN_HTTP": "maybe"}},
		{name: "cvd address without a scheme", env: map[string]string{"CVD_URL": "cvd.example.test"}},
		{name: "cvd address with credentials", env: map[string]string{"CVD_URL": "https://user:pass@cvd.example.test"}},
		{name: "cvd address with a query", env: map[string]string{"CVD_URL": "https://cvd.example.test/?a=b"}},
		{name: "cache lifetime too short", env: map[string]string{"CVD_CACHE_TTL": "100ms"}},
		{name: "cache lifetime too long", env: map[string]string{"CVD_CACHE_TTL": "48h"}},
		{name: "timeout too long", env: map[string]string{"CVD_TIMEOUT": "1m"}},
		{name: "timeout no duration", env: map[string]string{"CVD_TIMEOUT": "soon"}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg, err := Load(env(tc.env))
			if err == nil {
				t.Fatalf("Load() = %+v, error = nil, want an error", cfg)
			}
		})
	}
}

func TestLoadNeverQuotesTheCVDAddress(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{"CVD_URL": "https://user:hunter2@cvd.example.test"}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	if strings.Contains(err.Error(), "hunter2") || strings.Contains(err.Error(), "cvd.example.test") {
		t.Errorf("Load() error quotes the address: %v", err)
	}
}

func TestLoadReportsEveryProblemAtOnce(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{"LOG_LEVEL": "verbose", "TRUSTED_PROXIES": "not-a-cidr"}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	joined, ok := errors.Unwrap(err).(interface{ Unwrap() []error })
	if !ok || len(joined.Unwrap()) != 2 {
		t.Errorf("Load() error = %v, want two joined problems", err)
	}
}
