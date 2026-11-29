package main

import (
	"context"
	"errors"
	"net/http"

	"github.com/ostendorf-cloud/cv/client"
	"github.com/ostendorf-cloud/govue/api"

	"github.com/ostendorf-cloud/ostendorf.dev/cmd/api/internal/content"
)

// cvRoute is the one route of the cv data: the part of the document this
// site shows, in one language, de or en.
const cvRoute = "/api/cv/{lang}"

// codeNotConfigured is the error code of the 503 the cv route answers when
// the operator set no CVD_URL. It is stable: a client may match on it.
const codeNotConfigured = "not_configured"

// unavailableRetryAfter is the Retry-After value of the 503 placeholder. It
// matches the gap the content store waits after a failed read: a retry
// sooner than that only meets the same answer.
const unavailableRetryAfter = content.DefaultRetryGap

// documentSource returns the cv document of one language. *content.Store is
// the implementation. An error means no copy exists yet, and
// content.ErrNotConfigured that none can exist.
type documentSource interface {
	Get(ctx context.Context, lang string) (*client.Document, error)
}

// registerCV mounts the cv routes on mux.
func registerCV(mux *http.ServeMux, docs documentSource) {
	mux.Handle("GET "+cvRoute, cvHandler(docs))
	// Any other method gets the JSON error shape and an Allow header, not
	// the mux' plain text 405.
	mux.Handle(cvRoute, methodNotAllowed("GET, HEAD"))
}

// cvHandler answers GET /api/cv/{lang} with the cvResponse of that language.
//
// An unknown language is a 404. When no cvd is configured, the answer is a
// 503 with code not_configured and no Retry-After: waiting does not help
// until the operator sets one. When the store has no copy, the answer is the
// 503 placeholder: the error shape with code unavailable and a Retry-After
// header. The failure itself was logged once by the store, so the handler
// writes the error without logging it again.
func cvHandler(docs documentSource) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		lang := r.PathValue("lang")
		if lang != content.LangDE && lang != content.LangEN {
			api.WriteError(w, r, api.NotFound("unknown language"))
			return
		}

		doc, err := docs.Get(r.Context(), lang)
		if errors.Is(err, content.ErrNotConfigured) {
			api.WriteError(w, r, api.New(http.StatusServiceUnavailable, codeNotConfigured,
				"the cv data is not configured on this server").Exposed())
			return
		}
		if err != nil || doc == nil {
			unavailable := api.Unavailable("the cv data is not available right now, try again shortly").Exposed()
			unavailable.RetryAfter = unavailableRetryAfter
			api.WriteError(w, r, unavailable)
			return
		}

		// A failed write means the client is gone, and there is no second
		// way to tell it.
		_ = api.Write(w, http.StatusOK, newCVResponse(doc))
	})
}

// cvResponse is the part of the cv document this site shows: the projects,
// the skills with their categories, the tools and the certificates. The rest
// of the document, among it the contact data, the experience and the
// references, stays behind cvd and is never served from here. That includes
// every pointer to an experience entry: a skill's evidence names projects and
// certificates only. The keys are those of cvd's document, and the slices
// are never null, except a skill's evidence, which is null when it has none,
// as in cvd's document.
type cvResponse struct {
	SchemaVersion   int                    `json:"schema_version"`
	Language        string                 `json:"language"`
	Projects        []client.Project       `json:"projects"`
	Skills          []client.Skill         `json:"skills"`
	SkillCategories []client.SkillCategory `json:"skill_categories"`
	Tools           []client.Tool          `json:"tools"`
	Certificates    []client.Certificate   `json:"certificates"`
}

func newCVResponse(doc *client.Document) cvResponse {
	return cvResponse{
		SchemaVersion:   doc.SchemaVersion,
		Language:        doc.Language,
		Projects:        orEmpty(doc.Projects),
		Skills:          servedSkills(doc.Skills),
		SkillCategories: orEmpty(doc.SkillCategories),
		Tools:           orEmpty(doc.Tools),
		Certificates:    orEmpty(doc.Certificates),
	}
}

// The evidence types the API serves. Any other type, experience among it,
// points at an entry that stays behind cvd.
const (
	evidenceProject     = "project"
	evidenceCertificate = "certificate"
)

// servedSkills copies skills and drops the evidence entries of a type the API
// does not serve. It never writes to its argument, which the store shares with
// every request. A skill left with no evidence gets a nil list, which encodes
// as null like a skill that had none from cvd. A skill that had an empty list
// keeps it.
func servedSkills(skills []client.Skill) []client.Skill {
	out := make([]client.Skill, len(skills))
	for i, skill := range skills {
		if len(skill.Evidence) > 0 {
			var kept []client.Evidence
			for _, ev := range skill.Evidence {
				if ev.Type == evidenceProject || ev.Type == evidenceCertificate {
					kept = append(kept, ev)
				}
			}
			skill.Evidence = kept
		}
		out[i] = skill
	}
	return out
}

// orEmpty turns a nil slice into an empty one, so it encodes as [] and not
// null.
func orEmpty[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

// methodNotAllowed answers any request with 405 and the Allow header.
func methodNotAllowed(allow string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Allow", allow)
		api.WriteError(w, r, api.New(http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed"))
	})
}
