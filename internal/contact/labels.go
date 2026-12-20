// SPDX-License-Identifier: Apache-2.0

package contact

import (
	"strings"
	"time"
)

// Labels are the words of the plain text mail body. They are fixed text of
// this package, never visitor input.
type Labels struct {
	Name     string
	Email    string
	Message  string
	Consent  string
	Yes      string
	Received string
}

var (
	labelsEN = Labels{Name: "Name", Email: "Email", Message: "Message", Consent: "Consent", Yes: "yes", Received: "received"}
	labelsDE = Labels{Name: "Name", Email: "E-Mail", Message: "Nachricht", Consent: "Einwilligung", Yes: "ja", Received: "empfangen"}
)

// LabelsFor returns the labels of a language code. "de" gives German, "de-AT"
// too. Any other value, including an empty one, gives English.
func LabelsFor(lang string) Labels {
	primary, _, _ := strings.Cut(strings.ToLower(lang), "-")
	if primary == "de" {
		return labelsDE
	}
	return labelsEN
}

// Body writes the plain text body: the name and the address on one line each,
// a blank line, the message label and the message, a blank line and one line
// with the consent state and the time the server received the message. A line
// break in the name or the address is refused by [Validate], and the message
// follows its own label, so it cannot become a label of the body.
func (l Labels) Body(r Request) string {
	consent := l.Consent + ": "
	if r.Consent {
		consent += l.Yes
	} else {
		consent += "-"
	}
	return l.Name + ": " + r.Name + "\n" +
		l.Email + ": " + r.Email + "\n\n" +
		l.Message + ":\n" + r.Message + "\n\n" +
		consent + ", " + l.Received + " " + r.Received.UTC().Format(time.RFC3339) + "\n"
}
