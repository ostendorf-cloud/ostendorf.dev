// SPDX-License-Identifier: Apache-2.0

// Package problem is the error of the API: a stable code, a status and an
// optional field list, written as application/problem+json.
package problem

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
)

// The codes of the spec, gen.ProblemCode.
const (
	InvalidRequest       = "invalid_request"
	ValidationFailed     = "validation_failed"
	NotConfigured        = "not_configured"
	DataUnavailable      = "data_unavailable"
	PowRequired          = "pow_required"
	PowInvalid           = "pow_invalid"
	PowExpired           = "pow_expired"
	PowTooFast           = "pow_too_fast"
	PowReplay            = "pow_replay"
	PowBusy              = "pow_busy"
	RateLimited          = "rate_limited"
	MailLimit            = "mail_limit"
	TooLarge             = "too_large"
	UnsupportedMediaType = "unsupported_media_type"
	OriginRefused        = "origin_refused"
	SendFailed           = "send_failed"
	InternalError        = "internal_error"
)

// StatusByCode is the status of every code of the spec. A test keeps it in
// step with the enum of api/openapi.yaml.
var StatusByCode = map[string]int{
	InvalidRequest:       http.StatusBadRequest,
	ValidationFailed:     http.StatusUnprocessableEntity,
	NotConfigured:        http.StatusServiceUnavailable,
	DataUnavailable:      http.StatusServiceUnavailable,
	PowRequired:          http.StatusUnprocessableEntity,
	PowInvalid:           http.StatusUnprocessableEntity,
	PowExpired:           http.StatusUnprocessableEntity,
	PowTooFast:           http.StatusUnprocessableEntity,
	PowReplay:            http.StatusUnprocessableEntity,
	PowBusy:              http.StatusServiceUnavailable,
	RateLimited:          http.StatusTooManyRequests,
	MailLimit:            http.StatusServiceUnavailable,
	TooLarge:             http.StatusRequestEntityTooLarge,
	UnsupportedMediaType: http.StatusUnsupportedMediaType,
	OriginRefused:        http.StatusForbidden,
	SendFailed:           http.StatusBadGateway,
	InternalError:        http.StatusInternalServerError,
}

// Error is what a handler returns. The edge writes it with [Write].
type Error struct {
	Code   string
	Status int
	Title  string
	Detail string
	// Fields holds the code of each failed field with ValidationFailed.
	Fields map[string]string
	// RetryAfter is sent as Retry-After when it is positive.
	RetryAfter time.Duration
	// Err is the cause. It is logged and never sent. It must hold no visitor data.
	Err error
}

// New returns an Error with the status of code and title as its title.
func New(code, title string) *Error {
	status, ok := StatusByCode[code]
	if !ok {
		status = http.StatusInternalServerError
	}
	return &Error{Code: code, Status: status, Title: title}
}

// Error implements error. The text holds the code and the title only.
func (e *Error) Error() string { return e.Code + ": " + e.Title }

// Unwrap returns the cause.
func (e *Error) Unwrap() error { return e.Err }

// As returns the problem in err, or an internal_error that wraps err.
func As(err error) *Error {
	var p *Error
	if errors.As(err, &p) && p != nil {
		return p
	}
	e := New(InternalError, "Internal error")
	e.Err = err
	return e
}

// Write writes e as application/problem+json.
func Write(w http.ResponseWriter, e *Error) {
	body := gen.Problem{Type: "about:blank", Title: e.Title, Status: e.Status, Code: gen.ProblemCode(e.Code)}
	if e.Detail != "" {
		body.Detail = &e.Detail
	}
	if len(e.Fields) > 0 {
		fields := make(map[string]gen.FieldCode, len(e.Fields))
		for k, v := range e.Fields {
			fields[k] = gen.FieldCode(v)
		}
		body.Fields = &fields
	}
	if e.RetryAfter > 0 {
		seconds := int((e.RetryAfter + time.Second - 1) / time.Second)
		w.Header().Set("Retry-After", strconv.Itoa(max(seconds, 1)))
	}
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(e.Status)
	// A failed write means the client is gone and there is no second way to tell it.
	_ = json.NewEncoder(w).Encode(body)
}
