package main

import (
	"encoding/json"
	"errors"
	"html"
	"io/fs"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/ostendorf-cloud/govue/operator"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/frontendconfig"
)

// operatorTag finds the content of the operator meta tag in a served page.
var operatorTag = regexp.MustCompile(`<meta name="operator" content="([^"]*)">`)

// operatorOf reads the operator back out of a served page the way the page
// script does: the attribute value unescaped, then parsed as JSON.
func operatorOf(t *testing.T, page string) operator.Operator {
	t.Helper()
	m := operatorTag.FindStringSubmatch(page)
	if m == nil {
		t.Fatalf("the page has no operator tag: %q", page)
	}
	var got operator.Operator
	if err := json.Unmarshal([]byte(html.UnescapeString(m[1])), &got); err != nil {
		t.Fatalf("the operator tag is not JSON: %v", err)
	}
	return got
}

// TestEveryPageCarriesTheOperatorFromTheEnvironment proves the build holds
// the placeholder on every page, and the server serves each page with the
// operator of its environment in its place.
func TestEveryPageCarriesTheOperatorFromTheEnvironment(t *testing.T) {
	t.Parallel()

	pages(t, func(path, markup string) {
		if !strings.Contains(markup, operatorPlaceholder) {
			t.Errorf("the built page %s lacks the operator placeholder", path)
		}
	})

	env := map[string]string{
		"OPERATOR_COUNTRY": "Exampleland",
		"OPERATOR_PHONE":   "+00 000 0000000",
		"OPERATOR_VAT_ID":  "XX000000000",
	}
	want := operator.Operator{
		Name: "Erika Example", Street: "1 Example Street", PostalCode: "00000", City: "Exampletown",
		Email: "operator@example.test", Country: "Exampleland", Phone: "+00 000 0000000", VATID: "XX000000000",
	}
	h := server(t, env, options{}).Handler()
	for _, target := range append(pagePaths(t), "/de/imprint", "/en/privacy", "/en/nope") {
		rec := visit(t, h, target, nil)
		body := rec.Body.String()
		if strings.Contains(body, operatorPlaceholder) {
			t.Errorf("GET %s still carries the placeholder", target)
		}
		if rec.Code == http.StatusMovedPermanently || rec.Code == http.StatusFound {
			continue
		}
		if got := operatorOf(t, body); got != want {
			t.Errorf("GET %s serves another operator than the environment holds", target)
		}
	}
}

// TestOperatorValuesAreEscapedInThePage proves a value with markup in it
// stays inside its attribute and reaches the script intact.
func TestOperatorValuesAreEscapedInThePage(t *testing.T) {
	t.Parallel()

	const name = `"><script>alert(1)</script> & Co`
	h := server(t, map[string]string{"OPERATOR_NAME": name}, options{}).Handler()
	for _, target := range []string{"/en/imprint", "/de/privacy"} {
		body := visit(t, h, target, nil).Body.String()
		if strings.Contains(body, "<script>alert(1)") {
			t.Errorf("GET %s carries the operator name as markup", target)
		}
		if got := operatorOf(t, body).Name; got != name {
			t.Errorf("GET %s serves the name %q, want it unchanged", target, got)
		}
	}
}

// TestRateLimitPageNamesTheOperatorEmailEscaped proves the 429 page carries
// the address of the operator, as text.
func TestRateLimitPageNamesTheOperatorEmailEscaped(t *testing.T) {
	t.Parallel()

	env := map[string]string{
		"OPERATOR_EMAIL":   `a&b<i>@example.test`,
		"RATE_LIMIT_BURST": "1",
		"RATE_LIMIT_PER":   "1h",
	}
	h := server(t, env, options{}).Handler()
	visit(t, h, "/en/", nil)
	body := visit(t, h, "/en/", nil).Body.String()
	if !strings.Contains(body, "a&amp;b&lt;i&gt;@example.test") {
		t.Errorf("429 page = %q, want the escaped address", body)
	}
	if strings.Contains(body, "<i>") {
		t.Errorf("429 page = %q, want no markup from the address", body)
	}
}

// TestNewServerRefusesWithoutAValidOperator proves the server does not start
// for the zero operator, and for a build that lost the placeholder.
func TestNewServerRefusesWithoutAValidOperator(t *testing.T) {
	t.Parallel()

	t.Run("no operator", func(t *testing.T) {
		t.Parallel()
		_, err := newServer(frontendconfig.Config{}, build(t), slog.New(slog.DiscardHandler), options{})
		if !errors.Is(err, operator.ErrRequired) {
			t.Fatalf("newServer() error = %v, want operator.ErrRequired", err)
		}
	})

	t.Run("a page without the placeholder", func(t *testing.T) {
		t.Parallel()
		bare := fstest.MapFS{}
		for _, code := range languages {
			bare[code+"/index.html"] = &fstest.MapFile{Data: []byte("<!doctype html><title>x</title>")}
		}
		_, err := newServer(loadConfig(t, nil), bare, slog.New(slog.DiscardHandler), options{})
		if err == nil {
			t.Fatal("newServer() error = nil, want a refusal")
		}
	})

	t.Run("no language directory", func(t *testing.T) {
		t.Parallel()
		_, err := newServer(loadConfig(t, nil), fstest.MapFS{}, slog.New(slog.DiscardHandler), options{})
		if !errors.Is(err, fs.ErrNotExist) {
			t.Fatalf("newServer() error = %v, want fs.ErrNotExist", err)
		}
	})
}
