package frontendconfig

import (
	"log/slog"
	"testing"
	"time"
)

// env builds a getenv function over a fixed map. A key absent from the map
// behaves like an unset variable.
func env(values map[string]string) func(string) string {
	return func(key string) string { return values[key] }
}

func TestLoadAppliesDefaults(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.ListenAddr != DefaultListenAddr || cfg.AdminListenAddr != DefaultAdminListenAddr {
		t.Errorf("addresses = %q and %q, want the defaults", cfg.ListenAddr, cfg.AdminListenAddr)
	}
	if cfg.SiteURL.String() != DefaultSiteURL {
		t.Errorf("SiteURL = %q, want %q", cfg.SiteURL, DefaultSiteURL)
	}
	if cfg.LogLevel != slog.LevelInfo {
		t.Errorf("LogLevel = %v, want info", cfg.LogLevel)
	}
	if cfg.RateLimitBurst != DefaultRateLimitBurst || cfg.RateLimitPer != DefaultRateLimitPer {
		t.Errorf("rate limit = %d per %v, want the defaults", cfg.RateLimitBurst, cfg.RateLimitPer)
	}
	if cfg.AllowPlainHTTP || cfg.Development() {
		t.Error("plain HTTP or development is on by default")
	}
}

func TestLoadOverridesEachVariable(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name  string
		env   map[string]string
		check func(t *testing.T, cfg Config)
	}{
		{"LISTEN_ADDR", map[string]string{"LISTEN_ADDR": ":9090"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.ListenAddr != ":9090" {
				t.Errorf("ListenAddr = %q", cfg.ListenAddr)
			}
		}},
		{"ADMIN_ADDR", map[string]string{"ADMIN_ADDR": ":9091"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.AdminListenAddr != ":9091" {
				t.Errorf("AdminListenAddr = %q", cfg.AdminListenAddr)
			}
		}},
		{"SITE_URL", map[string]string{"SITE_URL": "https://staging.ostendorf.dev"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.SiteURL.Hostname() != "staging.ostendorf.dev" {
				t.Errorf("SiteURL = %q", cfg.SiteURL)
			}
		}},
		{"LOG_LEVEL", map[string]string{"LOG_LEVEL": "debug"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.LogLevel != slog.LevelDebug {
				t.Errorf("LogLevel = %v", cfg.LogLevel)
			}
		}},
		{"TRUSTED_PROXIES", map[string]string{"TRUSTED_PROXIES": "10.0.0.0/8, 192.168.1.10"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if len(cfg.TrustedProxies) != 2 {
				t.Errorf("TrustedProxies = %v, want two entries", cfg.TrustedProxies)
			}
		}},
		{"RATE_LIMIT", map[string]string{"RATE_LIMIT_BURST": "5", "RATE_LIMIT_PER": "10s"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.RateLimitBurst != 5 || cfg.RateLimitPer != 10*time.Second {
				t.Errorf("rate limit = %d per %v", cfg.RateLimitBurst, cfg.RateLimitPer)
			}
		}},
		{"ALLOW_PLAIN_HTTP", map[string]string{"ALLOW_PLAIN_HTTP": "true"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if !cfg.AllowPlainHTTP {
				t.Error("AllowPlainHTTP is off")
			}
		}},
		{"UMAMI", map[string]string{
			"UMAMI_URL":        "https://umami.example.test",
			"UMAMI_WEBSITE_ID": "0f1e2d3c-4b5a-4968-8776-655443322110",
		}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.Umami.URL != "https://umami.example.test" || cfg.Umami.WebsiteID != "0f1e2d3c-4b5a-4968-8776-655443322110" {
				t.Errorf("Umami = %+v", cfg.Umami)
			}
		}},
		{"UMAMI unset counts nothing", map[string]string{}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.Umami.URL != "" || cfg.Umami.WebsiteID != "" {
				t.Errorf("Umami = %+v, want no URL and no website id", cfg.Umami)
			}
		}},
		{EnvDevAPIProxy, map[string]string{EnvDevAPIProxy: "http://api:8080"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.DevAPIProxy != "http://api:8080" || !cfg.Development() {
				t.Errorf("DevAPIProxy = %q, Development() = %v", cfg.DevAPIProxy, cfg.Development())
			}
		}},
	}

	for _, tc := range tests {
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

	tests := []struct {
		name string
		env  map[string]string
	}{
		{"log level", map[string]string{"LOG_LEVEL": "verbose"}},
		{"trusted proxies", map[string]string{"TRUSTED_PROXIES": "nonsense"}},
		{"site url", map[string]string{"SITE_URL": "not-a-url"}},
		{"burst below the bound", map[string]string{"RATE_LIMIT_BURST": "0"}},
		{"period below the bound", map[string]string{"RATE_LIMIT_PER": "1ms"}},
		{"plain http not a bool", map[string]string{"ALLOW_PLAIN_HTTP": "maybe"}},
		{"umami url without a website id", map[string]string{"UMAMI_URL": "https://umami.example.test"}},
		{"umami website id without a url", map[string]string{"UMAMI_WEBSITE_ID": "0f1e2d3c-4b5a-4968-8776-655443322110"}},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if _, err := Load(env(tc.env)); err == nil {
				t.Fatalf("Load(%v) error = nil, want an error", tc.env)
			}
		})
	}
}

// TestLoadAggregatesEveryProblem proves one start reports all mistakes.
func TestLoadAggregatesEveryProblem(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{"LOG_LEVEL": "verbose", "TRUSTED_PROXIES": "nonsense"}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	joined, ok := err.(interface{ Unwrap() []error })
	if !ok || len(joined.Unwrap()) != 2 {
		t.Errorf("Load() error = %v, want two joined problems", err)
	}
}
