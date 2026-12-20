// SPDX-License-Identifier: Apache-2.0

package contact_test

import (
	"strings"
	"testing"
	"time"

	"github.com/google/go-cmp/cmp"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
)

func valid() contact.Request {
	return contact.Request{Name: "Ada Example", Email: "ada@example.org", Message: "Hello", Consent: true}
}

func TestValidate(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		mut  func(*contact.Request)
		want map[string]string
	}{
		{"valid", func(*contact.Request) {}, nil},
		{"valid with a multi line message", func(r *contact.Request) { r.Message = "a\n\tb\nc" }, nil},
		{"valid joiner in the name", func(r *contact.Request) { r.Name = "A\u200dB" }, nil},
		{"empty name", func(r *contact.Request) { r.Name = "" }, map[string]string{"name": "required"}},
		{"blank name", func(r *contact.Request) { r.Name = "\u200b\u3164" }, map[string]string{"name": "required"}},
		{"long name", func(r *contact.Request) { r.Name = strings.Repeat("ä", 201) }, map[string]string{"name": "too_long"}},
		{"name at the limit", func(r *contact.Request) { r.Name = strings.Repeat("ä", 200) }, nil},
		{"line break in the name", func(r *contact.Request) { r.Name = "a\nb" }, map[string]string{"name": "invalid_chars"}},
		{"format character in the name", func(r *contact.Request) { r.Name = "a\u202eb" }, map[string]string{"name": "invalid_chars"}},
		{"invalid utf-8 in the name", func(r *contact.Request) { r.Name = "a\xffb" }, map[string]string{"name": "invalid_chars"}},
		{"empty address", func(r *contact.Request) { r.Email = "" }, map[string]string{"email": "required"}},
		{"long address", func(r *contact.Request) { r.Email = strings.Repeat("a", 250) + "@example.org" }, map[string]string{"email": "too_long"}},
		{"non ASCII address", func(r *contact.Request) { r.Email = "bü@example.org" }, map[string]string{"email": "non_ascii_email"}},
		{"line break in the address", func(r *contact.Request) { r.Email = "a@example.org\nb" }, map[string]string{"email": "invalid_chars"}},
		{"no at sign", func(r *contact.Request) { r.Email = "ada" }, map[string]string{"email": "invalid"}},
		{"display name", func(r *contact.Request) { r.Email = "Ada <ada@example.org>" }, map[string]string{"email": "invalid"}},
		{"two addresses", func(r *contact.Request) { r.Email = "a@example.org, b@example.org" }, map[string]string{"email": "invalid"}},
		{"empty message", func(r *contact.Request) { r.Message = " \n " }, map[string]string{"message": "required"}},
		{"long message", func(r *contact.Request) { r.Message = strings.Repeat("ä", 5001) }, map[string]string{"message": "too_long"}},
		{"message at the limit", func(r *contact.Request) { r.Message = strings.Repeat("ä", 5000) }, nil},
		{"control character in the message", func(r *contact.Request) { r.Message = "a\x07b" }, map[string]string{"message": "invalid_chars"}},
		{"everything wrong", func(r *contact.Request) { *r = contact.Request{} }, map[string]string{"name": "required", "email": "required", "message": "required"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			r := valid()
			tc.mut(&r)
			if diff := cmp.Diff(tc.want, contact.Validate(contact.Normalize(r))); diff != "" {
				t.Fatalf("Validate (-want +got):\n%s", diff)
			}
		})
	}
}

func TestNormalize(t *testing.T) {
	t.Parallel()
	got := contact.Normalize(contact.Request{Name: "  Ada ", Email: " a@example.org\n", Message: "\r\n a\r\nb\rc \n"})
	want := contact.Request{Name: "Ada", Email: "a@example.org", Message: "a\nb\nc"}
	if diff := cmp.Diff(want, got); diff != "" {
		t.Fatalf("Normalize (-want +got):\n%s", diff)
	}
}

func TestBody(t *testing.T) {
	t.Parallel()
	r := contact.Request{
		Name: "Ada", Email: "ada@example.org", Message: "Line one\nLine two", Consent: true,
		Received: time.Date(2026, 12, 20, 22, 30, 0, 0, time.FixedZone("x", 3600)),
	}
	tests := []struct{ lang, want string }{
		{"en", "Name: Ada\nEmail: ada@example.org\n\nMessage:\nLine one\nLine two\n\nConsent: yes, received 2026-12-20T21:30:00Z\n"},
		{"", "Name: Ada\nEmail: ada@example.org\n\nMessage:\nLine one\nLine two\n\nConsent: yes, received 2026-12-20T21:30:00Z\n"},
		{"fr", "Name: Ada\nEmail: ada@example.org\n\nMessage:\nLine one\nLine two\n\nConsent: yes, received 2026-12-20T21:30:00Z\n"},
		{"de", "Name: Ada\nE-Mail: ada@example.org\n\nNachricht:\nLine one\nLine two\n\nEinwilligung: ja, empfangen 2026-12-20T21:30:00Z\n"},
		{"DE-at", "Name: Ada\nE-Mail: ada@example.org\n\nNachricht:\nLine one\nLine two\n\nEinwilligung: ja, empfangen 2026-12-20T21:30:00Z\n"},
	}
	for _, tc := range tests {
		if diff := cmp.Diff(tc.want, contact.LabelsFor(tc.lang).Body(r)); diff != "" {
			t.Errorf("language %q (-want +got):\n%s", tc.lang, diff)
		}
	}
}
