package apiconfig

import (
	"errors"
	"strings"
	"testing"
)

// CONTACT_TO is the recipient of every contact mail and belongs to the
// operator. The API has no default for it and refuses to start without one.
func TestLoadRefusesAMissingOrBlankContactTo(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		env  map[string]string
	}{
		{name: "unset", env: nil},
		{name: "empty", env: map[string]string{"CONTACT_TO": ""}},
		{name: "only spaces", env: map[string]string{"CONTACT_TO": "   "}},
		{name: "only a tab", env: map[string]string{"CONTACT_TO": "\t"}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg, err := Load(rawEnv(tc.env))
			if err == nil {
				t.Fatalf("Load() = %+v, error = nil, want an error", cfg)
			}
			if !errors.Is(err, errContactToRequired) {
				t.Errorf("Load() error = %v, want it to wrap %v", err, errContactToRequired)
			}
			if !strings.Contains(err.Error(), "CONTACT_TO") {
				t.Errorf("Load() error = %v, want it to name CONTACT_TO", err)
			}
		})
	}
}

func TestLoadNamesAMissingContactToBesideOtherProblems(t *testing.T) {
	t.Parallel()

	_, err := Load(rawEnv(map[string]string{"LOG_LEVEL": "verbose"}))
	if err == nil {
		t.Fatal("Load() error = nil, want an error")
	}
	if !errors.Is(err, errContactToRequired) {
		t.Errorf("Load() error = %v, want the missing recipient among the problems", err)
	}
	if !strings.Contains(err.Error(), "log level") {
		t.Errorf("Load() error = %v, want the log level problem too", err)
	}
}

func TestLoadAcceptsAContactToOnTheReservedDomain(t *testing.T) {
	t.Parallel()

	cfg, err := Load(rawEnv(map[string]string{"CONTACT_TO": "inbox@example.test"}))
	if err != nil {
		t.Fatalf("Load() error = %v, want nil", err)
	}
	if got := cfg.Contact.To.Address; got != "inbox@example.test" {
		t.Errorf("Contact.To = %q, want inbox@example.test", got)
	}
}
