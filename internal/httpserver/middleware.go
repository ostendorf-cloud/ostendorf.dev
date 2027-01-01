// SPDX-License-Identifier: Apache-2.0

package httpserver

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/problem"
)

type ctxKey struct{}

// RequestID returns the ID of the request in ctx, or "".
func RequestID(ctx context.Context) string {
	id, _ := ctx.Value(ctxKey{}).(string)
	return id
}

// ContextHandler adds the request ID to every log record made with a context
// that carries one.
type ContextHandler struct{ slog.Handler }

// Handle implements slog.Handler.
func (h ContextHandler) Handle(ctx context.Context, r slog.Record) error {
	if id := RequestID(ctx); id != "" {
		r.AddAttrs(slog.String("request_id", id))
	}
	return h.Handler.Handle(ctx, r)
}

// WithAttrs implements slog.Handler.
func (h ContextHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return ContextHandler{h.Handler.WithAttrs(attrs)}
}

// WithGroup implements slog.Handler.
func (h ContextHandler) WithGroup(name string) slog.Handler {
	return ContextHandler{h.Handler.WithGroup(name)}
}

// stripAPIPrefix lets /api/v1/... and /v1/... reach the same routes, for an
// ingress that cannot rewrite a path. The prefix may follow the path of the
// site, as in /site/api/v1/... . It changes the request in place, so the route
// pattern the mux sets stays readable by the middleware outside it.
func stripAPIPrefix(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if rest, ok := apiRest(r.URL.Path); ok {
			r.URL.Path = rest
			r.URL.RawPath = ""
		}
		next.ServeHTTP(w, r)
	})
}

// apiRest returns the path after the first /api segment that leads to a
// route, with a leading slash.
func apiRest(path string) (string, bool) {
	if rest, ok := strings.CutPrefix(path, "/api"); ok && (rest == "" || rest[0] == '/') {
		return "/" + strings.TrimPrefix(rest, "/"), true
	}
	if i := strings.Index(path, "/api/v1/"); i > 0 {
		return path[i+len("/api"):], true
	}
	return "", false
}

// allowOrigin lets the page on origin read every answer, errors included. No
// other origin gets a CORS header. The API has no cookie, so it allows no
// credentials.
func allowOrigin(origin string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Add("Vary", "Origin")
		if r.Header.Get("Origin") == origin {
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Access-Control-Expose-Headers", "Retry-After")
		}
		next.ServeHTTP(w, r)
	})
}

// preflight answers the question a browser asks before a request that is not a
// simple one, such as a JSON body.
func preflight(origin, methods string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") == origin {
			h := w.Header()
			h.Set("Access-Control-Allow-Methods", methods)
			h.Set("Access-Control-Allow-Headers", "Content-Type, If-None-Match")
			h.Set("Access-Control-Max-Age", "600")
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

func requestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var raw [8]byte
		_, _ = rand.Read(raw[:])
		id := hex.EncodeToString(raw[:])
		w.Header().Set("X-Request-ID", id)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, id)))
	})
}

// recorder keeps the status of a response.
type recorder struct {
	http.ResponseWriter
	status int
	wrote  bool
}

func (r *recorder) WriteHeader(status int) {
	if !r.wrote {
		r.status, r.wrote = status, true
	}
	r.ResponseWriter.WriteHeader(status)
}

func (r *recorder) Write(b []byte) (int, error) {
	if !r.wrote {
		r.status, r.wrote = http.StatusOK, true
	}
	return r.ResponseWriter.Write(b)
}

func (r *recorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }

// recoverPanic answers 500 and logs the type of the panic value only: the
// value can hold what the visitor sent.
func recoverPanic(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() { //nolint:contextcheck // A false positive: the deferred function takes the context from the request.
			if p := recover(); p != nil {
				handlePanic(r.Context(), logger, w, p)
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func handlePanic(ctx context.Context, logger *slog.Logger, w http.ResponseWriter, p any) {
	if err, ok := p.(error); ok && errors.Is(err, http.ErrAbortHandler) {
		panic(p)
	}
	logger.ErrorContext(ctx, "handler panicked", "type", typeName(p))
	problem.Write(w, problem.New(problem.InternalError, "Internal error"))
}

// routePath returns the path of the matched route pattern, or "unmatched".
func routePath(r *http.Request) string {
	if r.Pattern == "" {
		return "unmatched"
	}
	_, path, ok := strings.Cut(r.Pattern, " ")
	if !ok {
		return r.Pattern
	}
	return path
}

// observe logs the request and counts it. The log line holds the time, the
// method, the route path, the status and the duration. It never holds a query,
// an address, a header or a body.
func observe(logger *slog.Logger, m *Metrics, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &recorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		took := time.Since(start)
		route := routePath(r)
		if m != nil {
			m.observe(route, r.Method, rec.status, took)
		}
		level := slog.LevelInfo
		if route == "/healthz" || route == "/readyz" {
			level = slog.LevelDebug
		}
		logger.Log(r.Context(), level, "request",
			"method", r.Method, "path", route, "status", rec.status, "duration_ms", took.Milliseconds())
	})
}

func limitBody(limit int64, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			r.Body = http.MaxBytesReader(w, r.Body, limit)
		}
		next.ServeHTTP(w, r)
	})
}

func typeName(v any) string { return fmt.Sprintf("%T", v) }
