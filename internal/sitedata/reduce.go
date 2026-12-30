// SPDX-License-Identifier: Apache-2.0

// Package sitedata reduces CV documents from ostendorf-cloud/cv into the
// public JSON shapes served by ostendorf.dev and bundled at build time.
// Reduction copies named fields only, so unknown or private upstream fields
// never leak.
package sitedata

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/ostendorf-cloud/cv"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
)

const schemaVersion = 1

// ParseCV decodes one cv.<lang>.json file and verifies its schema version and language.
func ParseCV(raw []byte, wantLang string) (cv.CV, error) {
	var doc cv.CV
	if err := json.Unmarshal(raw, &doc); err != nil {
		return cv.CV{}, fmt.Errorf("sitedata: decode cv.%s.json: %w", wantLang, err)
	}
	if doc.SchemaVersion != schemaVersion {
		return cv.CV{}, fmt.Errorf("sitedata: cv.%s.json: schema_version is %d, want %d", wantLang, doc.SchemaVersion, schemaVersion)
	}
	if string(doc.Language) != wantLang {
		return cv.CV{}, fmt.Errorf("sitedata: cv.%s.json: language is %q, want %q", wantLang, doc.Language, wantLang)
	}
	return doc, nil
}

// ReduceCV copies only the public CV fields that ostendorf.dev uses.
func ReduceCV(doc cv.CV) gen.CvResponse {
	experience := make([]gen.CvExperience, 0, len(doc.Experience))
	for _, e := range doc.Experience {
		experience = append(experience, gen.CvExperience{
			Id:       e.Id,
			Title:    e.Title,
			Employer: e.Employer,
			Start:    e.Start,
			End:      cloneStringPtr(e.End),
		})
	}
	education := make([]gen.CvEducation, 0, len(doc.Education))
	for _, e := range doc.Education {
		education = append(education, gen.CvEducation{
			Id:          e.Id,
			Degree:      e.Degree,
			Institution: e.Institution,
			Start:       e.Start,
			End:         cloneStringPtr(e.End),
		})
	}
	engagements := make([]gen.CvEngagement, 0, len(doc.Engagements))
	for _, e := range doc.Engagements {
		engagements = append(engagements, gen.CvEngagement{
			Id:       e.Id,
			Industry: cloneStringPtr(e.Industry),
			Start:    cloneStringPtr(e.Start),
			End:      cloneStringPtr(e.End),
		})
	}
	skills := make([]gen.CvSkill, 0, len(doc.Skills))
	for _, s := range doc.Skills {
		skills = append(skills, gen.CvSkill{
			Id:   s.Id,
			Name: s.Name,
		})
	}
	return gen.CvResponse{
		Experience:  experience,
		Education:   education,
		Engagements: engagements,
		Skills:      skills,
	}
}

type buildEducation struct {
	gen.CvEducation
	Grade  *string `json:"grade,omitempty"`
	Thesis string  `json:"thesis,omitempty"`
}

// BuildCV is the prerender input. The public API uses gen.CvResponse.
type BuildCV struct {
	gen.CvResponse
	Education []buildEducation `json:"education"`
}

// ReduceBuildCV adds the education details requested for the static CV page.
func ReduceBuildCV(doc cv.CV, german cv.CV) BuildCV {
	reduced := ReduceCV(doc)
	theses := make(map[string]string, 2)
	for _, result := range german.ExamResults {
		_, title, _ := strings.Cut(result.Name, ":")
		theses[result.Id] = strings.TrimSpace(title)
	}

	education := make([]buildEducation, 0, len(reduced.Education))
	for i, entry := range reduced.Education {
		detail := buildEducation{CvEducation: entry, Grade: doc.Education[i].Grade}
		switch entry.Id {
		case "fh-aachen-msc-computer-science":
			detail.Thesis = theses["master-thesis"]
		case "fh-aachen-bsc-computer-science":
			detail.Thesis = theses["bachelor-thesis"]
		}
		education = append(education, detail)
	}

	return BuildCV{CvResponse: reduced, Education: education}
}

// ReduceProjects copies only the public project fields from a cvd project snapshot.
func ReduceProjects(snap cv.Projects) gen.ProjectsResponse {
	return reduceProjectList(snap.Items, snap.RefreshedAt)
}

// ReduceProjectsFromCV copies only the public project fields from a rendered CV document.
func ReduceProjectsFromCV(doc cv.CV, refreshedAt *time.Time) gen.ProjectsResponse {
	return reduceProjectList(doc.Projects, refreshedAt)
}

func reduceProjectList(src []cv.Project, refreshedAt *time.Time) gen.ProjectsResponse {
	items := make([]gen.Project, 0, len(src))
	for _, p := range src {
		items = append(items, reduceProject(p))
	}
	var refreshed *time.Time
	if refreshedAt != nil {
		t := refreshedAt.UTC()
		refreshed = &t
	}
	return gen.ProjectsResponse{
		Items:       items,
		RefreshedAt: refreshed,
	}
}

func reduceProject(p cv.Project) gen.Project {
	summary := p.Description
	if p.Summary != nil && *p.Summary != "" {
		summary = *p.Summary
	}
	categoryID := p.CategoryId
	if categoryID == "" {
		categoryID = slugify(p.Category)
	}
	techs := make([]string, len(p.Technologies))
	copy(techs, p.Technologies)

	links := make([]gen.ProjectLink, 0)
	if p.Links != nil {
		for _, l := range *p.Links {
			linkType := gen.ProjectLinkType(l.Type)
			if linkType.Valid() {
				links = append(links, gen.ProjectLink{
					Type: linkType,
					Url:  l.Url,
				})
			}
		}
	}

	var release *gen.ProjectRelease
	if p.LatestRelease != nil {
		release = &gen.ProjectRelease{
			Tag:         p.LatestRelease.Tag,
			PublishedAt: cloneStringPtr(p.LatestRelease.PublishedAt),
		}
	}

	return gen.Project{
		Id:       p.Id,
		Name:     p.Name,
		Summary:  summary,
		Audience: p.Audience,
		Category: gen.ProjectCategory{
			Id:   categoryID,
			Name: p.Category,
		},
		Technologies:  techs,
		License:       p.License,
		LicenseKind:   string(p.LicenseKind),
		State:         string(p.State),
		Links:         links,
		LatestRelease: release,
	}
}

func cloneStringPtr(p *string) *string {
	if p == nil {
		return nil
	}
	v := *p
	return &v
}

func slugify(s string) string {
	var b strings.Builder
	prevDash := false
	for _, r := range strings.ToLower(strings.TrimSpace(s)) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevDash = false
		} else if !prevDash && b.Len() > 0 {
			b.WriteByte('-')
			prevDash = true
		}
	}
	return strings.TrimRight(b.String(), "-")
}
