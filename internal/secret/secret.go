// SPDX-License-Identifier: Apache-2.0

// Package secret holds the type of a value that must never reach a log line,
// an error or a response.
package secret

import (
	"fmt"
	"log/slog"
)

const redacted = "[redacted]"

// Secret holds a secret value. Every way to print it, format it, log it or
// encode it gives [redacted]. The value is read only through [Secret.Reveal].
type Secret struct{ value string }

// New returns a Secret that holds value.
func New(value string) Secret { return Secret{value: value} }

// Reveal returns the value. Call it only where the value is used.
func (s Secret) Reveal() string { return s.value }

// Empty reports whether the secret holds no value.
func (s Secret) Empty() bool { return s.value == "" }

// String implements fmt.Stringer.
func (Secret) String() string { return redacted }

// GoString implements fmt.GoStringer, for %#v.
func (Secret) GoString() string { return redacted }

// Format implements fmt.Formatter, so no verb prints the value.
func (Secret) Format(f fmt.State, _ rune) { _, _ = f.Write([]byte(redacted)) }

// LogValue implements slog.LogValuer.
func (Secret) LogValue() slog.Value { return slog.StringValue(redacted) }

// MarshalText implements encoding.TextMarshaler, which JSON also uses.
func (Secret) MarshalText() ([]byte, error) { return []byte(redacted), nil }

// MarshalJSON implements json.Marshaler.
func (Secret) MarshalJSON() ([]byte, error) { return []byte(`"` + redacted + `"`), nil }
