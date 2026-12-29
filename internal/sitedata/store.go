// SPDX-License-Identifier: Apache-2.0

package sitedata

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/ostendorf-cloud/cv"
)

// Resource is one pre-encoded JSON response and its strong ETag.
type Resource struct {
	Body []byte
	ETag string
}

// SnapshotReader is the subset of *cv.Reader that Store uses.
type SnapshotReader interface {
	Refresh(ctx context.Context) error
	Snapshot(lang string) (cv.Snapshot, bool)
}

// Metrics records cvd refresh outcomes and timestamps.
type Metrics interface {
	CVDRefresh(ok bool)
	CVDLastSuccess(at time.Time)
}

type noMetrics struct{}

func (noMetrics) CVDRefresh(bool)          {}
func (noMetrics) CVDLastSuccess(time.Time) {}

type cached struct {
	projects map[string]Resource
	cv       map[string]Resource
}

// Store refreshes data from cvd and serves pre-encoded reduced JSON responses.
type Store struct {
	reader   SnapshotReader
	interval time.Duration
	logger   *slog.Logger
	metrics  Metrics
	now      func() time.Time
	current  atomic.Pointer[cached]
}

// NewStore builds a Store backed by reader.
func NewStore(reader SnapshotReader, interval time.Duration, logger *slog.Logger, metrics Metrics) *Store {
	if logger == nil {
		logger = slog.Default()
	}
	if metrics == nil {
		metrics = noMetrics{}
	}
	return &Store{
		reader:   reader,
		interval: interval,
		logger:   logger,
		metrics:  metrics,
		now:      time.Now,
	}
}

// Projects returns the reduced projects response for lang ("de" or "en").
func (s *Store) Projects(lang string) (Resource, bool) {
	c := s.current.Load()
	if c == nil {
		return Resource{}, false
	}
	res, ok := c.projects[lang]
	return res, ok
}

// CV returns the reduced CV response for lang ("de" or "en").
func (s *Store) CV(lang string) (Resource, bool) {
	c := s.current.Load()
	if c == nil {
		return Resource{}, false
	}
	res, ok := c.cv[lang]
	return res, ok
}

// Refresh fetches both languages from cvd and atomically replaces the cached reduced responses.
// On error, the previous cached responses stay untouched.
func (s *Store) Refresh(ctx context.Context) error {
	if err := s.reader.Refresh(ctx); err != nil {
		if ctx.Err() == nil {
			s.metrics.CVDRefresh(false)
			s.logger.WarnContext(ctx, "cvd refresh failed", "error", err.Error())
		}
		return err
	}
	next := &cached{
		projects: make(map[string]Resource, 2),
		cv:       make(map[string]Resource, 2),
	}
	for _, lang := range []string{"de", "en"} {
		snap, ok := s.reader.Snapshot(lang)
		if !ok {
			err := fmt.Errorf("sitedata: missing %s snapshot after refresh", lang)
			s.metrics.CVDRefresh(false)
			s.logger.WarnContext(ctx, "cvd refresh failed", "error", err.Error())
			return err
		}
		projBytes, err := json.Marshal(ReduceProjects(snap.Projects))
		if err != nil {
			s.metrics.CVDRefresh(false)
			s.logger.WarnContext(ctx, "cvd refresh failed", "error", err.Error())
			return err
		}
		cvBytes, err := json.Marshal(ReduceCV(snap.CV))
		if err != nil {
			s.metrics.CVDRefresh(false)
			s.logger.WarnContext(ctx, "cvd refresh failed", "error", err.Error())
			return err
		}
		next.projects[lang] = makeResource(projBytes)
		next.cv[lang] = makeResource(cvBytes)
	}
	s.current.Store(next)
	s.metrics.CVDRefresh(true)
	s.metrics.CVDLastSuccess(s.now().UTC())
	return nil
}

// Run refreshes immediately and at the configured interval until ctx ends.
// Failures back off starting at one second, doubling up to one minute or the interval.
func (s *Store) Run(ctx context.Context) {
	backoff := time.Second
	for ctx.Err() == nil {
		delay := s.interval
		if err := s.Refresh(ctx); err != nil {
			if ctx.Err() != nil {
				return
			}
			delay = min(delay, backoff)
			backoff = min(2*backoff, time.Minute)
		} else {
			backoff = time.Second
		}
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
	}
}

func makeResource(body []byte) Resource {
	return Resource{
		Body: body,
		ETag: fmt.Sprintf(`"%x"`, sha256.Sum256(body)),
	}
}
