package frontendconfig

import (
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/govue/operator"
)

// fixtureOperator is a valid operator of invented values on the reserved
// example.org domain. It never names a real person.
var fixtureOperator = map[string]string{
	"OPERATOR_NAME":        "Example Operator",
	"OPERATOR_STREET":      "1 Example Street",
	"OPERATOR_POSTAL_CODE": "00000",
	"OPERATOR_CITY":        "Exampletown",
	"OPERATOR_EMAIL":       "contact@example.org",
}

// env builds a getenv function over a fixed map, on top of the fixture
// operator, which Load requires. A key absent from both behaves like an unset
// variable. A value in the map wins over the fixture.
func env(values map[string]string) func(string) string {
	return func(key string) string {
		if v, ok := values[key]; ok {
			return v
		}
		return fixtureOperator[key]
	}
}

func TestLoadAppliesDefaults(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(nil))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if cfg.ListenAddr != DefaultListenAddr || cfg.MetricsListenAddr != DefaultMetricsListenAddr {
		t.Errorf("addresses = %q and %q, want the defaults", cfg.ListenAddr, cfg.MetricsListenAddr)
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
		{"ADDR", map[string]string{"ADDR": ":9090"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.ListenAddr != ":9090" {
				t.Errorf("ListenAddr = %q", cfg.ListenAddr)
			}
		}},
		{"METRICS_ADDR", map[string]string{"METRICS_ADDR": ":9091"}, func(t *testing.T, cfg Config) {
			t.Helper()
			if cfg.MetricsListenAddr != ":9091" {
				t.Errorf("MetricsListenAddr = %q", cfg.MetricsListenAddr)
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

// TestLoadReadsTheOperatorFromTheEnvironment proves the five required
// variables and the optional ones reach Config.Operator.
func TestLoadReadsTheOperatorFromTheEnvironment(t *testing.T) {
	t.Parallel()

	cfg, err := Load(env(map[string]string{
		"OPERATOR_COUNTRY": "Exampleland",
		"OPERATOR_PHONE":   "+00 000 0000000",
		"OPERATOR_VAT_ID":  "XX000000000",
	}))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	want := operator.Operator{
		Name: "Example Operator", Street: "1 Example Street", PostalCode: "00000", City: "Exampletown",
		Email: "contact@example.org", Country: "Exampleland", Phone: "+00 000 0000000", VATID: "XX000000000",
	}
	if cfg.Operator != want {
		t.Error("Operator is not the operator of the environment")
	}
}

// TestLoadRefusesAMissingOrPlaceholderOperator proves the start fails, and
// that the error names the variable and never the value.
func TestLoadRefusesAMissingOrPlaceholderOperator(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		env      map[string]string
		variable string
		want     error
	}{
		{"name missing", map[string]string{"OPERATOR_NAME": ""}, operator.EnvName, operator.ErrRequired},
		{"street missing", map[string]string{"OPERATOR_STREET": ""}, operator.EnvStreet, operator.ErrRequired},
		{"postal code missing", map[string]string{"OPERATOR_POSTAL_CODE": ""}, operator.EnvPostalCode, operator.ErrRequired},
		{"city missing", map[string]string{"OPERATOR_CITY": ""}, operator.EnvCity, operator.ErrRequired},
		{"email missing", map[string]string{"OPERATOR_EMAIL": ""}, operator.EnvEmail, operator.ErrRequired},
		{"name is a bracket placeholder", map[string]string{"OPERATOR_NAME": "[Your name]"}, operator.EnvName, operator.ErrPlaceholder},
		{"street is TODO", map[string]string{"OPERATOR_STREET": "TODO"}, operator.EnvStreet, operator.ErrPlaceholder},
		{"email is not an address", map[string]string{"OPERATOR_EMAIL": "no-address"}, operator.EnvEmail, operator.ErrInvalidEmail},
		{"optional phone is a placeholder", map[string]string{"OPERATOR_PHONE": "changeme"}, operator.EnvPhone, operator.ErrPlaceholder},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			_, err := Load(env(tc.env))
			if !errors.Is(err, tc.want) {
				t.Fatalf("Load() error = %v, want %v", err, tc.want)
			}
			var fe *operator.FieldError
			if !errors.As(err, &fe) || fe.Variable != tc.variable {
				t.Errorf("Load() error names %+v, want the variable %s", fe, tc.variable)
			}
			for _, value := range tc.env {
				if value != "" && strings.Contains(err.Error(), value) {
					t.Errorf("Load() error quotes the value %q", value)
				}
			}
		})
	}
}

// TestLoadRefusesAnEmptyEnvironmentOperator proves a deployment that sets no
// OPERATOR_ variable at all does not start, and learns every missing one.
func TestLoadRefusesAnEmptyEnvironmentOperator(t *testing.T) {
	t.Parallel()

	_, err := Load(func(string) string { return "" })
	if !errors.Is(err, operator.ErrRequired) {
		t.Fatalf("Load() error = %v, want operator.ErrRequired", err)
	}
	for _, variable := range []string{
		operator.EnvName, operator.EnvStreet, operator.EnvPostalCode, operator.EnvCity, operator.EnvEmail,
	} {
		if !strings.Contains(err.Error(), variable) {
			t.Errorf("Load() error = %v, want it to name %s", err, variable)
		}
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

// TestLoadReportsTheOperatorWithTheOtherProblems proves a refused operator
// is one more problem of the same start, not a reason to hide the rest.
func TestLoadReportsTheOperatorWithTheOtherProblems(t *testing.T) {
	t.Parallel()

	_, err := Load(env(map[string]string{"LOG_LEVEL": "verbose", "OPERATOR_NAME": ""}))
	joined, ok := err.(interface{ Unwrap() []error })
	if !ok || len(joined.Unwrap()) != 2 {
		t.Fatalf("Load() error = %v, want two joined problems", err)
	}
	if !errors.Is(err, operator.ErrRequired) {
		t.Errorf("Load() error = %v, want operator.ErrRequired among them", err)
	}
}
