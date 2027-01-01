// SPDX-License-Identifier: Apache-2.0

// Package httpserver builds the HTTP handler of the API and the servers around
// it. The API serves /v1/... . On the host of the site it also serves
// /api/v1/..., for a proxy that cannot rewrite a path. On a host of its own it
// has no such prefix and answers the page with CORS headers. Middleware from
// outside in: request ID, CORS, panic recovery, access log with metrics, body
// limit.
package httpserver

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/getkin/kin-openapi/openapi3filter"
	nethttpmiddleware "github.com/oapi-codegen/nethttp-middleware"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/contact"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/problem"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

const dataCacheControl = "public, max-age=300"

// DataProvider serves reduced site data snapshots.
type DataProvider interface {
	Projects(lang string) (sitedata.Resource, bool)
	CV(lang string) (sitedata.Resource, bool)
}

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
	// Data is optional; nil answers 503 not_configured on /v1/projects and /v1/cv.
	Data DataProvider
	// CrossOrigin is the origin of the page when the API has a host of its own.
	// It is the only origin CORS allows. Empty means the page and the API share
	// one host, with the API below /api and without CORS.
	CrossOrigin string
	Logger      *slog.Logger
	// Metrics is optional.
	Metrics *Metrics
}

// New returns the handler of the API.
func New(opts Options) (http.Handler, error) {
	spec, err := gen.GetSpec()
	if err != nil {
		return nil, fmt.Errorf("httpserver: embedded spec: %w", err)
	}
	// The servers entries name hosts and the proxy prefix. The router of the
	// validator matches the path without them.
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
	mux.HandleFunc("GET /v1/projects", serveData(opts.Data, func(d DataProvider, lang string) (sitedata.Resource, bool) {
		return d.Projects(lang)
	}))
	mux.HandleFunc("GET /v1/cv", serveData(opts.Data, func(d DataProvider, lang string) (sitedata.Resource, bool) {
		return d.CV(lang)
	}))
	mux.Handle("POST /v1/contact-challenges", api)
	mux.Handle("POST /v1/contact-messages", api)
	if opts.CrossOrigin != "" {
		mux.HandleFunc("OPTIONS /v1/projects", preflight(opts.CrossOrigin, "GET, HEAD"))
		mux.HandleFunc("OPTIONS /v1/cv", preflight(opts.CrossOrigin, "GET, HEAD"))
		mux.HandleFunc("OPTIONS /v1/contact-challenges", preflight(opts.CrossOrigin, "POST"))
		mux.HandleFunc("OPTIONS /v1/contact-messages", preflight(opts.CrossOrigin, "POST"))
	}

	h := limitBody(contact.MaxBodyBytes, mux)
	h = observe(logger, opts.Metrics, h)
	h = recoverPanic(logger, h)
	if opts.CrossOrigin != "" {
		return requestID(allowOrigin(opts.CrossOrigin, h)), nil
	}
	return stripAPIPrefix(requestID(h)), nil
}

func serveData(provider DataProvider, lookup func(DataProvider, string) (sitedata.Resource, bool)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		lang, valid := parseLangQuery(r.URL.RawQuery)
		if !valid {
			writeProblem(w, r, problem.New(problem.InvalidRequest, "lang must be de or en"))
			return
		}
		if provider == nil {
			writeProblem(w, r, problem.New(problem.NotConfigured, "Site data is not configured"))
			return
		}
		res, ready := lookup(provider, lang)
		if !ready {
			writeProblem(w, r, problem.New(problem.DataUnavailable, "Site data is not available yet"))
			return
		}
		h := w.Header()
		h.Set("ETag", res.ETag)
		h.Set("Cache-Control", dataCacheControl)
		if etagMatches(r.Header.Values("If-None-Match"), res.ETag) {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		h.Set("Content-Type", "application/json")
		h.Set("Content-Length", strconv.Itoa(len(res.Body)))
		w.WriteHeader(http.StatusOK)
		if r.Method != http.MethodHead {
			_, _ = w.Write(res.Body)
		}
	}
}

func writeProblem(w http.ResponseWriter, r *http.Request, e *problem.Error) {
	if r.Method == http.MethodHead {
		w.Header().Set("Content-Type", "application/problem+json")
		w.WriteHeader(e.Status)
		return
	}
	problem.Write(w, e)
}

func parseLangQuery(rawQuery string) (string, bool) {
	q, err := url.ParseQuery(rawQuery)
	if err != nil || len(q) != 1 || len(q["lang"]) != 1 {
		return "", false
	}
	lang := q.Get("lang")
	if lang != "de" && lang != "en" {
		return "", false
	}
	return lang, true
}

func etagMatches(headers []string, etag string) bool {
	for _, line := range headers {
		for tag := range strings.SplitSeq(line, ",") {
			tag = strings.TrimSpace(tag)
			if tag == "*" || strings.TrimPrefix(tag, "W/") == etag {
				return true
			}
		}
	}
	return false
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
