// SPDX-License-Identifier: Apache-2.0

// Package httpserver builds the HTTP handler of the API and the servers around
// it. The API serves /v1/... and also /api/v1/..., for a proxy that cannot
// rewrite a path. Middleware from outside in: request ID, panic recovery,
// access log with metrics, body limit.
package httpserver

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/getkin/kin-openapi/openapi3filter"
	nethttpmiddleware "github.com/oapi-codegen/nethttp-middleware"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/problem"
)

// contactStrict adapts contact.Service to gen.StrictServerInterface for the contact routes.
type contactStrict struct{ *contact.Service }

func (contactStrict) GetCv(context.Context, gen.GetCvRequestObject) (gen.GetCvResponseObject, error) {
	return nil, problem.New(problem.NotConfigured, "Site data is not configured")
}

func (contactStrict) HeadCv(context.Context, gen.HeadCvRequestObject) (gen.HeadCvResponseObject, error) {
	return nil, problem.New(problem.NotConfigured, "Site data is not configured")
}

func (contactStrict) GetProjects(context.Context, gen.GetProjectsRequestObject) (gen.GetProjectsResponseObject, error) {
	return nil, problem.New(problem.NotConfigured, "Site data is not configured")
}

func (contactStrict) HeadProjects(context.Context, gen.HeadProjectsRequestObject) (gen.HeadProjectsResponseObject, error) {
	return nil, problem.New(problem.NotConfigured, "Site data is not configured")
}

// Options configures [New].
type Options struct {
	Contact *contact.Service
	Logger  *slog.Logger
	// Metrics is optional.
	Metrics *Metrics
}

// New returns the handler of the API.
func New(opts Options) (http.Handler, error) {
	spec, err := gen.GetSpec()
	if err != nil {
		return nil, fmt.Errorf("httpserver: embedded spec: %w", err)
	}
	// The servers entry names the proxy prefix. The router of the validator
	// matches the path without it.
	spec.Servers = nil
	validator := nethttpmiddleware.OapiRequestValidatorWithOptions(spec, &nethttpmiddleware.Options{
		Options:               openapi3filter.Options{},
		SilenceServersWarning: true,
		ErrorHandler: func(w http.ResponseWriter, _ string, _ int) {
			problem.Write(w, problem.New(problem.InvalidRequest, "The request is not valid"))
		},
	})

	logger := opts.Logger
	strict := gen.NewStrictHandlerWithOptions(contactStrict{opts.Contact}, nil, gen.StrictHTTPServerOptions{
		RequestErrorHandlerFunc: func(w http.ResponseWriter, _ *http.Request, _ error) {
			problem.Write(w, problem.New(problem.InvalidRequest, "The request body is not valid"))
		},
		ResponseErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			e := problem.As(err)
			if e.Err != nil {
				logger.ErrorContext(r.Context(), "request failed", "code", e.Code, "status", e.Status, "cause", e.Err.Error())
			} else {
				logger.DebugContext(r.Context(), "request refused", "code", e.Code, "status", e.Status)
			}
			// The cause stays in the log.
			e.Err = nil
			problem.Write(w, e)
		},
	})
	generated := gen.HandlerWithOptions(strict, gen.StdHTTPServerOptions{
		ErrorHandlerFunc: func(w http.ResponseWriter, _ *http.Request, _ error) {
			problem.Write(w, problem.New(problem.InvalidRequest, "The request is not valid"))
		},
	})
	api := opts.Contact.Gate(validator(generated))

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", ok)
	mux.HandleFunc("GET /readyz", ok)
	mux.Handle("POST /v1/contact-challenges", api)
	mux.Handle("POST /v1/contact-messages", api)

	h := limitBody(contact.MaxBodyBytes, mux)
	h = observe(logger, opts.Metrics, h)
	h = recoverPanic(logger, h)
	h = requestID(h)
	return stripAPIPrefix(h), nil
}

func ok(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	_, _ = w.Write([]byte("ok\n"))
}

// NewServer returns a server with the timeouts of the service layout.
func NewServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           h,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
}
