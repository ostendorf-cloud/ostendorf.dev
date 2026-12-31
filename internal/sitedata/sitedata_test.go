// SPDX-License-Identifier: Apache-2.0

package sitedata_test

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/go-cmp/cmp"
	"github.com/ostendorf-cloud/cv"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

func strPtr(s string) *string { return &s }

func TestReduceDropsPrivateAndUnknownFields(t *testing.T) {
	t.Parallel()
	raw := []byte(`{
		"schema_version": 1,
		"language": "en",
		"unknown_future_field": "secret-future-value",
		"contact": {
			"email": "private@example.test",
			"address": {"street": "Secret Street 42", "city": "Aachen"},
			"profiles": [{"id": "gh", "platform": "GitHub", "url": "https://github.com/example"}]
		},
		"references": [{"id": "ref1", "name": "Jane Reference", "role": "Manager"}],
		"experience": [{
			"id": "exp-1",
			"employer": "Stackmeister",
			"title": "Engineer",
			"start": "2026-03",
			"end": null,
			"summary": "Private experience summary",
			"location": "Remote",
			"employment_type": "Full-time",
			"extra_exp": "leaked-exp"
		}],
		"education": [{
			"id": "edu-1",
			"institution": "University",
			"degree": "M.Sc.",
			"start": "2024-03",
			"end": "2026-02",
			"summary": "Private edu summary",
			"grade": "1,6"
		}],
		"engagements": [{
			"id": "eng-1",
			"experience": "exp-1",
			"title": "Internal project title",
			"industry": "Public sector",
			"start": "2026",
			"end": null,
			"summary": "Long engagement summary",
            "short_title": "Short project title",
            "short_text": "Short project text",
            "icon": "Cloud",
            "technology_ids": ["new-tool"]
		}],
        "technology_groups": [{"id": "new-group", "name": "New group", "order": 1}],
        "technologies": [{"id": "new-tool", "group_id": "new-group", "name": "New tool", "placement": "featured", "order": 1}],
        "hosting_technology_ids": ["new-tool"],
		"skills": [{
			"id": "go",
			"name": "Go",
			"level": "expert",
			"evidence": [{"type": "project", "ref": "p1"}],
			"category": "programming"
		}],
		"projects": [{
			"id": "p1",
			"name": "Proj One",
			"description": "Fallback description",
			"summary": "Short summary",
			"audience": "Platform teams",
			"category": "Tools",
			"category_id": "tools",
			"github_repo": "owner/p1",
			"technologies": ["Go", "Vue"],
			"license": "Apache-2.0",
			"license_kind": "future_license_kind",
			"state": "future_state",
			"emoji": "🚀",
			"topics": ["internal-topic"],
			"archived": false,
			"links": [
				{"type": "repository", "url": "https://github.com/owner/p1"},
				{"type": "demo", "url": "https://demo.example.test"},
				{"type": "docs", "url": "https://docs.example.test"},
				{"type": "website", "url": "https://p1.example.test"},
				{"type": "unknown", "url": "https://other.example.test"}
			],
			"latest_release": {
				"tag": "v1.2.3",
				"name": "Release 1.2.3",
				"url": "https://github.com/owner/p1/releases/tag/v1.2.3",
				"published_at": "2026-06-01T12:00:00Z"
			},
			"languages": [{"name": "Go", "bytes": 12345}],
			"extra_project_field": "secret-project-extra"
		}, {
			"id": "p2",
			"name": "Proj Two",
			"description": "Description used when summary is missing",
			"audience": "Developers",
			"category": "Web Apps",
			"category_id": "",
			"github_repo": "owner/p2",
			"technologies": ["TypeScript"],
			"license": "Elastic-2.0",
			"license_kind": "source_available",
			"state": "in_development"
		}],
		"certificates": [{"id": "c1", "name": "Cert", "issuer": "Org", "issued": "2025-01", "valid_until": null}],
		"languages": [],
		"volunteering": [],
		"awards": [],
		"exam_results": [],
		"courses": [],
		"publications": [],
		"patents": [],
		"skill_categories": [],
		"tools": []
	}`)

	doc, err := sitedata.ParseCV(raw, "en")
	if err != nil {
		t.Fatalf("ParseCV: %v", err)
	}

	gotCV := sitedata.ReduceCV(doc)
	wantCV := gen.CvResponse{
		Experience: []gen.CvExperience{{
			Id: "exp-1", Title: "Engineer", Employer: "Stackmeister", Start: "2026-03", End: nil,
		}},
		Education: []gen.CvEducation{{
			Id: "edu-1", Degree: "M.Sc.", Institution: "University", Start: "2024-03", End: strPtr("2026-02"),
		}},
		Engagements: []gen.CvEngagement{{
			Id: "eng-1", Industry: strPtr("Public sector"), Start: strPtr("2026"), End: nil,
			Experience: strPtr("exp-1"), ShortTitle: strPtr("Short project title"),
			ShortText: strPtr("Short project text"), Icon: strPtr("Cloud"), TechnologyIds: &[]string{"new-tool"},
		}},
		Skills:               []gen.CvSkill{{Id: "go", Name: "Go"}},
		TechnologyGroups:     &[]gen.CvTechnologyGroup{{Id: "new-group", Name: "New group"}},
		Technologies:         &[]gen.CvTechnology{{Id: "new-tool", GroupId: "new-group", Name: "New tool", Placement: gen.Featured}},
		HostingTechnologyIds: &[]string{"new-tool"},
	}
	if diff := cmp.Diff(wantCV, gotCV); diff != "" {
		t.Fatalf("ReduceCV mismatch (-want +got):\n%s", diff)
	}

	refreshed := time.Date(2026, 12, 28, 10, 0, 0, 0, time.UTC)
	gotProjects := sitedata.ReduceProjects(cv.Projects{Items: doc.Projects, RefreshedAt: &refreshed})
	wantProjects := gen.ProjectsResponse{
		RefreshedAt: &refreshed,
		Items: []gen.Project{
			{
				Id:           "p1",
				Name:         "Proj One",
				Summary:      "Short summary",
				Audience:     "Platform teams",
				Category:     gen.ProjectCategory{Id: "tools", Name: "Tools"},
				Technologies: []string{"Go", "Vue"},
				License:      "Apache-2.0",
				LicenseKind:  "future_license_kind",
				State:        "future_state",
				Links: []gen.ProjectLink{
					{Type: gen.Repository, Url: "https://github.com/owner/p1"},
					{Type: gen.Docs, Url: "https://docs.example.test"},
					{Type: gen.Website, Url: "https://p1.example.test"},
				},
				LatestRelease: &gen.ProjectRelease{
					Tag:         "v1.2.3",
					PublishedAt: strPtr("2026-06-01T12:00:00Z"),
				},
			},
			{
				Id:            "p2",
				Name:          "Proj Two",
				Summary:       "Description used when summary is missing",
				Audience:      "Developers",
				Category:      gen.ProjectCategory{Id: "web-apps", Name: "Web Apps"},
				Technologies:  []string{"TypeScript"},
				License:       "Elastic-2.0",
				LicenseKind:   "source_available",
				State:         "in_development",
				Links:         []gen.ProjectLink{},
				LatestRelease: nil,
			},
		},
	}
	if diff := cmp.Diff(wantProjects, gotProjects); diff != "" {
		t.Fatalf("ReduceProjects mismatch (-want +got):\n%s", diff)
	}

	cvJSON, err := json.Marshal(gotCV)
	if err != nil {
		t.Fatal(err)
	}
	projJSON, err := json.Marshal(gotProjects)
	if err != nil {
		t.Fatal(err)
	}
	combined := string(cvJSON) + "\n" + string(projJSON)
	for _, forbidden := range []string{
		"private@example.test",
		"Secret Street 42",
		"Jane Reference",
		"secret-future-value",
		"Private experience summary",
		"leaked-exp",
		"Private edu summary",
		"1,6",
		"Internal project title",
		"Long engagement summary",
		"demo.example.test",
		"other.example.test",
		"secret-project-extra",
		"internal-topic",
		"Release 1.2.3",
		"12345",
	} {
		if strings.Contains(combined, forbidden) {
			t.Errorf("reduced output leaked %q:\n%s", forbidden, combined)
		}
	}
}

func TestParseCVValidation(t *testing.T) {
	t.Parallel()
	if _, err := sitedata.ParseCV([]byte(`{`), "en"); err == nil {
		t.Error("expected error on invalid JSON")
	}
	if _, err := sitedata.ParseCV([]byte(`{"schema_version":2,"language":"en"}`), "en"); err == nil {
		t.Error("expected error on wrong schema_version")
	}
	if _, err := sitedata.ParseCV([]byte(`{"schema_version":1,"language":"de"}`), "en"); err == nil {
		t.Error("expected error on wrong language")
	}
}

func TestReduceProjectsFromCVNilRefresh(t *testing.T) {
	t.Parallel()
	got := sitedata.ReduceProjectsFromCV(cv.CV{}, nil)
	if got.RefreshedAt != nil || got.Items == nil || len(got.Items) != 0 {
		t.Fatalf("got = %+v", got)
	}
}
