// SPDX-License-Identifier: Apache-2.0

package sitedata_test

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"testing"
	"time"

	"github.com/ostendorf-cloud/cv"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

type stubReader struct {
	mu    sync.Mutex
	err   error
	snaps map[string]cv.Snapshot
}

func (s *stubReader) Refresh(context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.err
}

func (s *stubReader) Snapshot(lang string) (cv.Snapshot, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	snap, ok := s.snaps[lang]
	return snap, ok
}

type stubMetrics struct {
	okCount  int
	errCount int
	lastGood time.Time
}

func (m *stubMetrics) CVDRefresh(ok bool) {
	if ok {
		m.okCount++
	} else {
		m.errCount++
	}
}

func (m *stubMetrics) CVDLastSuccess(at time.Time) { m.lastGood = at }

func TestStoreKeepsLastGoodAnswerOnFailure(t *testing.T) {
	t.Parallel()
	snap := func(lang string) cv.Snapshot {
		return cv.Snapshot{
			CV: cv.CV{},
			Projects: cv.Projects{
				Items: []cv.Project{{
					Id:          "cv",
					Name:        "cv",
					Description: "desc " + lang,
					Category:    "Tools",
					CategoryId:  "tools",
					Audience:    "Devs",
					License:     "Apache-2.0",
					LicenseKind: "open_source",
					State:       "active",
				}},
			},
		}
	}
	reader := &stubReader{
		snaps: map[string]cv.Snapshot{"de": snap("de"), "en": snap("en")},
	}
	metrics := &stubMetrics{}
	store := sitedata.NewStore(reader, time.Minute, slog.New(slog.DiscardHandler), metrics)

	if _, ok := store.Projects("en"); ok {
		t.Fatal("expected not ready before first refresh")
	}
	if err := store.Refresh(context.Background()); err != nil {
		t.Fatalf("first refresh: %v", err)
	}
	firstProj, ok := store.Projects("en")
	if !ok || firstProj.ETag == "" {
		t.Fatalf("expected projects after first refresh, got %+v %v", firstProj, ok)
	}
	if _, ok := store.CV("de"); !ok {
		t.Fatal("expected cv after first refresh")
	}
	if metrics.okCount != 1 || metrics.errCount != 0 || metrics.lastGood.IsZero() {
		t.Fatalf("metrics = %+v", metrics)
	}

	// Subsequent failure must keep the last good answer untouched.
	reader.mu.Lock()
	reader.err = errors.New("upstream unavailable")
	reader.mu.Unlock()
	if err := store.Refresh(context.Background()); err == nil {
		t.Fatal("expected error on failing refresh")
	}
	afterProj, ok := store.Projects("en")
	if !ok || afterProj.ETag != firstProj.ETag || string(afterProj.Body) != string(firstProj.Body) {
		t.Fatalf("cached projects changed on failure: %+v vs %+v", afterProj, firstProj)
	}
	if metrics.okCount != 1 || metrics.errCount != 1 {
		t.Fatalf("metrics after failure = %+v", metrics)
	}
}
