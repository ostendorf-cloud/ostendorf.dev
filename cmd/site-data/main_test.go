// SPDX-License-Identifier: Apache-2.0

package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
)

func sampleCVJSON(lang string) string {
	return `{
		"schema_version": 1,
		"language": "` + lang + `",
		"contact": {"email": "private@example.test", "address": {"street": "Secret 1", "city": "Aachen"}, "profiles": []},
		"references": [{"id": "r1", "name": "Ref Person", "role": "Lead"}],
		"experience": [{"id": "exp1", "employer": "Stackmeister", "title": "Engineer", "start": "2026-03", "end": null, "summary": null, "location": null, "employment_type": null}],
		"education": [{"id": "fh-aachen-msc-computer-science", "institution": "Uni", "degree": "M.Sc.", "start": "2024-03", "end": "2026-02", "summary": null, "grade": "1,6"}],
		"engagements": [{"id": "eng1", "experience": "exp1", "title": "Secret Title", "industry": "Public", "start": "2026", "end": null, "summary": "Long"}],
		"skills": [{"id": "go", "name": "Go", "level": "expert", "evidence": [], "category": "prog"}],
		"projects": [{
			"id": "cv",
			"github_repo": "ostendorf-cloud/cv",
			"name": "cv",
			"description": "Desc",
			"summary": "Summary ` + lang + `",
			"audience": "Maintainers",
			"category": "Tools",
			"category_id": "tools",
			"technologies": ["Go"],
			"license": "Apache-2.0",
			"license_kind": "open_source",
			"state": "active",
			"emoji": null,
			"links": [{"type": "repository", "url": "https://github.com/ostendorf-cloud/cv"}],
			"latest_release": {"tag": "v0.2.0", "name": "v0.2.0", "url": null, "published_at": "2026-12-28T23:00:00Z"}
		}],
		"certificates": [], "languages": [], "volunteering": [], "awards": [],
		"exam_results": [
			{"id": "master-thesis", "name": "Thesis: Titel ` + lang + `: Untertitel"},
			{"id": "other", "name": "Private exam result"}
		], "courses": [], "publications": [], "patents": [],
		"skill_categories": [], "tools": []
	}`
}

func TestRunWritesReducedFilesWithGermanThesisInBothLanguages(t *testing.T) {
	t.Parallel()
	inDir := t.TempDir()
	outDir := filepath.Join(t.TempDir(), "cv")
	for _, lang := range []string{"de", "en"} {
		if err := os.WriteFile(filepath.Join(inDir, "cv."+lang+".json"), []byte(sampleCVJSON(lang)), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	var out bytes.Buffer
	if err := run([]string{"--in", inDir, "--out", outDir}, &out); err != nil {
		t.Fatalf("run: %v", err)
	}
	for _, lang := range []string{"de", "en"} {
		cvRaw, err := os.ReadFile(filepath.Join(outDir, "cv."+lang+".json")) //nolint:gosec // Test directory.
		if err != nil {
			t.Fatal(err)
		}
		var cvDoc struct {
			gen.CvResponse
			Education []struct {
				Grade  string
				Thesis string
			} `json:"education"`
		}
		if err := json.Unmarshal(cvRaw, &cvDoc); err != nil {
			t.Fatal(err)
		}
		if len(cvDoc.Experience) != 1 || len(cvDoc.Skills) != 1 {
			t.Fatalf("cv.%s = %+v", lang, cvDoc)
		}
		if len(cvDoc.Education) != 1 || cvDoc.Education[0].Grade != "1,6" ||
			cvDoc.Education[0].Thesis != "Titel de: Untertitel" {
			t.Fatalf("cv.%s education = %+v", lang, cvDoc.Education)
		}
		if strings.Contains(string(cvRaw), "private@example.test") ||
			strings.Contains(string(cvRaw), "Ref Person") ||
			strings.Contains(string(cvRaw), "Private exam result") {
			t.Fatalf("cv.%s leaked private field: %s", lang, cvRaw)
		}

		projRaw, err := os.ReadFile(filepath.Join(outDir, "projects."+lang+".json")) //nolint:gosec // Test directory.
		if err != nil {
			t.Fatal(err)
		}
		var projDoc gen.ProjectsResponse
		if err := json.Unmarshal(projRaw, &projDoc); err != nil {
			t.Fatal(err)
		}
		if projDoc.RefreshedAt != nil || len(projDoc.Items) != 1 || projDoc.Items[0].Summary != "Summary "+lang {
			t.Fatalf("projects.%s = %+v", lang, projDoc)
		}
	}
}

func TestRunFailsWithoutWritingOnBadInput(t *testing.T) {
	t.Parallel()
	inDir := t.TempDir()
	outDir := filepath.Join(t.TempDir(), "out")
	if err := os.WriteFile(filepath.Join(inDir, "cv.de.json"), []byte(sampleCVJSON("de")), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(inDir, "cv.en.json"), []byte(`{"schema_version":2,"language":"en"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := run([]string{"--in", inDir, "--out", outDir}, &out); err == nil {
		t.Fatal("expected error on bad input")
	}
	if _, err := os.Stat(outDir); !os.IsNotExist(err) {
		t.Fatalf("outDir should not exist after failure: %v", err)
	}
}
