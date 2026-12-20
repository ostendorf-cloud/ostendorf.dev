// SPDX-License-Identifier: Apache-2.0

// Package mail builds one plain text mail with a fixed envelope and sends it
// over SMTP with the standard library.
//
// The builder is strict on purpose. From, To, Reply-To and Subject are plain
// ASCII, a control character in any of them is refused, and no header takes a
// value that contains a line break. Visitor text belongs in the body, which is
// quoted-printable encoded, and in Reply-To, which must be one plain mailbox.
package mail

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"mime/quotedprintable"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

// The limits of a message.
const (
	MaxSubjectBytes   = 255
	MaxBodyBytes      = 256 << 10
	MaxRecipients     = 20
	MaxAddressBytes   = 254
	MaxLocalPartBytes = 64
	MaxNameBytes      = 200
)

// ErrInvalid is the parent of every refusal of the builder.
var ErrInvalid = errors.New("mail: invalid message")

// Message is one mail. Every field except Body is checked as a header value.
type Message struct {
	// From is one mailbox, with an optional ASCII display name.
	From string
	// To is the list of recipients, one mailbox each.
	To []string
	// ReplyTo is optional and one plain mailbox.
	ReplyTo string
	// Subject is plain ASCII text.
	Subject string
	// Body is UTF-8 text.
	Body string
}

var addrSpec = regexp.MustCompile("^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*" +
	"@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$")

func invalid(field, rule string) error {
	return fmt.Errorf("%w: %s %s", ErrInvalid, field, rule)
}

// checkASCII refuses everything but printable ASCII and the space.
func checkASCII(field, s string) error {
	for i := range len(s) {
		if s[i] < 0x20 || s[i] > 0x7e {
			return invalid(field, "is not printable ASCII")
		}
	}
	return nil
}

func parseAddress(field, raw string) (*mail.Address, error) {
	if raw == "" {
		return nil, invalid(field, "is empty")
	}
	if len(raw) > MaxAddressBytes+MaxNameBytes+4 {
		return nil, invalid(field, "is too long")
	}
	if err := checkASCII(field, raw); err != nil {
		return nil, err
	}
	if strings.ContainsAny(raw, ";:") && hasGroupSyntax(raw) {
		return nil, invalid(field, "is not a single address")
	}
	a, err := mail.ParseAddress(raw)
	if err != nil {
		return nil, invalid(field, "is not a single address")
	}
	if len(a.Address) > MaxAddressBytes || !addrSpec.MatchString(a.Address) {
		return nil, invalid(field, "is not a plain ASCII address")
	}
	if local, _, _ := strings.Cut(a.Address, "@"); len(local) > MaxLocalPartBytes {
		return nil, invalid(field, "has too long a local part")
	}
	if len(a.Name) > MaxNameBytes {
		return nil, invalid(field, "has too long a name")
	}
	return a, nil
}

// hasGroupSyntax reports a semicolon outside a quoted string and outside a
// comment, the end of an RFC 5322 group, which the parser may accept.
func hasGroupSyntax(s string) bool {
	quoted, depth := false, 0
	for i := 0; i < len(s); i++ {
		switch c := s[i]; {
		case c == '\\' && (quoted || depth > 0):
			i++
		case quoted:
			quoted = c != '"'
		case c == '"' && depth == 0:
			quoted = true
		case c == '(':
			depth++
		case c == ')' && depth > 0:
			depth--
		case c == ';' && depth == 0:
			return true
		}
	}
	return false
}

type built struct {
	from  string
	rcpts []string
	data  []byte
}

// Build checks m and returns the bytes of the mail, for a dry run.
func Build(m Message) ([]byte, error) {
	b, err := build(m, time.Now(), rand.Reader)
	if err != nil {
		return nil, err
	}
	return b.data, nil
}

func build(m Message, now time.Time, random io.Reader) (built, error) {
	from, err := parseAddress("From", m.From)
	if err != nil {
		return built{}, err
	}
	if len(m.To) == 0 || len(m.To) > MaxRecipients {
		return built{}, invalid("To", fmt.Sprintf("needs one to %d addresses", MaxRecipients))
	}
	to := make([]*mail.Address, len(m.To))
	rcpts := make([]string, len(m.To))
	for i, raw := range m.To {
		if to[i], err = parseAddress("To", raw); err != nil {
			return built{}, err
		}
		rcpts[i] = to[i].Address
	}
	var replyTo *mail.Address
	if m.ReplyTo != "" {
		if replyTo, err = parseAddress("Reply-To", m.ReplyTo); err != nil {
			return built{}, err
		}
	}
	if err := checkASCII("Subject", m.Subject); err != nil {
		return built{}, err
	}
	if len(m.Subject) > MaxSubjectBytes {
		return built{}, invalid("Subject", "is too long")
	}
	if !utf8.ValidString(m.Body) || strings.ContainsRune(m.Body, 0) {
		return built{}, invalid("Body", "is not UTF-8 text")
	}
	if len(m.Body) > MaxBodyBytes {
		return built{}, invalid("Body", "is too long")
	}

	var id [16]byte
	if _, err := io.ReadFull(random, id[:]); err != nil {
		return built{}, fmt.Errorf("mail: message id: %w", err)
	}
	_, domain, _ := strings.Cut(from.Address, "@")

	var buf bytes.Buffer
	header := func(name, value string) error {
		line := name + ": " + value
		if len(line) > 998 {
			return invalid(name, "needs a line over 998 bytes")
		}
		buf.WriteString(line + "\r\n")
		return nil
	}
	headers := [][2]string{{"From", from.String()}, {"To", joinAddresses(to)}}
	if replyTo != nil {
		headers = append(headers, [2]string{"Reply-To", replyTo.String()})
	}
	headers = append(headers,
		[2]string{"Subject", m.Subject},
		[2]string{"Date", now.UTC().Format(time.RFC1123Z)},
		[2]string{"Message-ID", "<" + hex.EncodeToString(id[:]) + "@" + domain + ">"},
		[2]string{"Auto-Submitted", "auto-generated"},
		[2]string{"MIME-Version", "1.0"},
		[2]string{"Content-Type", "text/plain; charset=utf-8"},
		[2]string{"Content-Transfer-Encoding", "quoted-printable"},
	)
	for _, h := range headers {
		if err := header(h[0], h[1]); err != nil {
			return built{}, err
		}
	}
	buf.WriteString("\r\n")

	qp := quotedprintable.NewWriter(&buf)
	if _, err := qp.Write([]byte(normalizeNewlines(m.Body))); err != nil {
		return built{}, fmt.Errorf("mail: encode body: %w", err)
	}
	if err := qp.Close(); err != nil {
		return built{}, fmt.Errorf("mail: encode body: %w", err)
	}
	return built{from: from.Address, rcpts: rcpts, data: buf.Bytes()}, nil
}

func joinAddresses(list []*mail.Address) string {
	parts := make([]string, len(list))
	for i, a := range list {
		parts[i] = a.String()
	}
	return strings.Join(parts, ", ")
}

func normalizeNewlines(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.ReplaceAll(s, "\r", "\n")
}
