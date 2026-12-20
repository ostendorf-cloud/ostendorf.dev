// SPDX-License-Identifier: Apache-2.0

package ratelimit

import (
	"testing"
	"time"
)

type fakeClock struct{ now time.Time }

func (c *fakeClock) Now() time.Time { return c.now }

func TestTake(t *testing.T) {
	t.Parallel()
	c := &fakeClock{now: time.Unix(1_800_000_000, 0)}
	l := New(2, time.Minute, 10)
	l.Now = c.Now

	for i := range 2 {
		if ok, _ := l.Take("a"); !ok {
			t.Fatalf("take %d refused", i)
		}
	}
	ok, wait := l.Take("a")
	if ok || wait != 30*time.Second {
		t.Fatalf("Take = %v, %v, want refused after 30s", ok, wait)
	}
	if ok, _ := l.Take("b"); !ok {
		t.Fatal("another key shares the bucket")
	}
	c.now = c.now.Add(30 * time.Second)
	if ok, _ := l.Take("a"); !ok {
		t.Fatal("the bucket did not refill")
	}
}

func TestPeekDoesNotTake(t *testing.T) {
	t.Parallel()
	l := New(1, time.Minute, 10)
	for range 3 {
		if ok, _ := l.Peek("a"); !ok {
			t.Fatal("Peek took a token")
		}
	}
}

func TestKeyCountIsBounded(t *testing.T) {
	t.Parallel()
	l := New(1, time.Hour, 3)
	for _, k := range []string{"a", "b", "c", "d", "e", "f"} {
		l.Take(k)
	}
	if got := l.Len(); got > 3 {
		t.Fatalf("Len = %d, want at most 3", got)
	}
}

func TestSweepDropsRefilledBuckets(t *testing.T) {
	t.Parallel()
	c := &fakeClock{now: time.Unix(1_800_000_000, 0)}
	l := New(1, time.Second, 100)
	l.Now = c.Now
	l.Take("a")
	l.Take("b")
	c.now = c.now.Add(2 * time.Minute)
	l.Take("c")
	if got := l.Len(); got != 1 {
		t.Fatalf("Len = %d, want 1", got)
	}
}
