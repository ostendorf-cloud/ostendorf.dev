// SPDX-License-Identifier: Apache-2.0

package problem_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/problem"
)

func TestStatusTableMatchesSpec(t *testing.T) {
	t.Parallel()
	spec, err := gen.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	var fromSpec []string
	for _, v := range spec.Components.Schemas["ProblemCode"].Value.Enum {
		fromSpec = append(fromSpec, v.(string))
	}
	var fromTable []string
	for code := range problem.StatusByCode {
		fromTable = append(fromTable, code)
	}
	slices.Sort(fromSpec)
	slices.Sort(fromTable)
	if !slices.Equal(fromSpec, fromTable) {
		t.Fatalf("spec codes %v, table codes %v", fromSpec, fromTable)
	}
	for code, status := range problem.StatusByCode {
		if !gen.ProblemCode(code).Valid() {
			t.Errorf("%s is not a generated code", code)
		}
		if status < 400 || status > 599 {
			t.Errorf("%s has status %d", code, status)
		}
	}
}

func TestWrite(t *testing.T) {
	t.Parallel()
	e := problem.New(problem.ValidationFailed, "Some fields are invalid")
	e.Fields = map[string]string{"email": "invalid"}
	e.RetryAfter = 1500 * time.Millisecond
	rec := httptest.NewRecorder()
	problem.Write(rec, e)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d", rec.Code)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/problem+json" {
		t.Fatalf("content type = %q", got)
	}
	if got := rec.Header().Get("Retry-After"); got != "2" {
		t.Fatalf("Retry-After = %q", got)
	}
	var body gen.Problem
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Code != gen.ProblemCodeValidationFailed || (*body.Fields)["email"] != gen.FieldCode("invalid") || body.Type != "about:blank" {
		t.Fatalf("body = %+v", body)
	}
}

func TestAsHidesTheCause(t *testing.T) {
	t.Parallel()
	e := problem.As(http.ErrBodyNotAllowed)
	if e.Code != problem.InternalError || e.Status != http.StatusInternalServerError || e.Err == nil {
		t.Fatalf("As = %+v", e)
	}
	rec := httptest.NewRecorder()
	problem.Write(rec, e)
	if got := rec.Body.String(); !json.Valid([]byte(got)) || strings.Contains(got, http.ErrBodyNotAllowed.Error()) {
		t.Fatalf("body = %q", got)
	}
}
