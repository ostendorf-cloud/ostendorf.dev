// SPDX-License-Identifier: Apache-2.0

package pow

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

type vectorFile struct {
	Material      string `json:"material"`
	Audience      string `json:"audience"`
	MaxNumber     int64  `json:"maxNumber"`
	MinAgeSeconds int64  `json:"minAgeSeconds"`
	Hashes        []struct {
		Salt      string `json:"salt"`
		Number    int64  `json:"number"`
		Challenge string `json:"challenge"`
	} `json:"hashes"`
	Cases []struct {
		Name     string   `json:"name"`
		Now      int64    `json:"now"`
		Audience string   `json:"audience"`
		Solution Solution `json:"solution"`
		Want     string   `json:"want"`
	} `json:"cases"`
}

func loadVectors(t *testing.T) vectorFile {
	t.Helper()
	raw, err := os.ReadFile("testdata/vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectorFile
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	return v
}

var wantErrors = map[string]error{
	"ok":        nil,
	"malformed": ErrMalformed,
	"signature": ErrSignature,
	"wrong":     ErrWrong,
	"expired":   ErrExpired,
	"too_fast":  ErrTooFast,
}

func TestVectorHashes(t *testing.T) {
	t.Parallel()
	for _, h := range loadVectors(t).Hashes {
		if got := Hash(h.Salt, h.Number); got != h.Challenge {
			t.Errorf("Hash(%q, %d) = %s, want %s", h.Salt, h.Number, got, h.Challenge)
		}
	}
}

func TestVectorCases(t *testing.T) {
	t.Parallel()
	v := loadVectors(t)
	for _, c := range v.Cases {
		t.Run(c.Name, func(t *testing.T) {
			t.Parallel()
			audience := v.Audience
			if c.Audience != "" {
				audience = c.Audience
			}
			now := time.Unix(c.Now, 0)
			svc, err := New(Config{
				Audience:  audience,
				Keys:      [][]byte{[]byte(v.Material)},
				MaxNumber: v.MaxNumber,
				MinAge:    time.Duration(v.MinAgeSeconds) * time.Second,
				Now:       func() time.Time { return now },
			})
			if err != nil {
				t.Fatal(err)
			}
			want, ok := wantErrors[c.Want]
			if !ok {
				t.Fatalf("unknown outcome %q", c.Want)
			}
			if got := svc.Verify(c.Solution); !errors.Is(got, want) || (want == nil && got != nil) {
				t.Fatalf("Verify = %v, want %v", got, want)
			}
		})
	}
}

type fixedRand struct{ n byte }

func (r *fixedRand) Read(p []byte) (int, error) {
	for i := range p {
		r.n++
		p[i] = r.n
	}
	return len(p), nil
}

type clock struct{ t time.Time }

func (c *clock) now() time.Time { return c.t }

func solve(t *testing.T, ch Challenge) Solution {
	t.Helper()
	for n := int64(0); n <= ch.MaxNumber; n++ {
		if Hash(ch.Salt, n) == ch.Challenge {
			return Solution{Algorithm: ch.Algorithm, Challenge: ch.Challenge, Number: n, Salt: ch.Salt, Signature: ch.Signature}
		}
	}
	t.Fatal("no solution")
	return Solution{}
}

func newService(t *testing.T, c *clock, mut func(*Config)) *Service {
	t.Helper()
	cfg := Config{
		Audience:  "example.test",
		Keys:      [][]byte{bytes.Repeat([]byte("k"), 32)},
		MaxNumber: 500,
		Now:       c.now,
		Rand:      &fixedRand{},
	}
	if mut != nil {
		mut(&cfg)
	}
	s, err := New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestCreateVerify(t *testing.T) {
	t.Parallel()
	start := time.Unix(1_800_000_000, 0)
	tests := []struct {
		name    string
		advance time.Duration
		reuse   bool
		want    error
	}{
		{name: "solved after the minimum age", advance: 4 * time.Second},
		{name: "too fast", advance: time.Second, want: ErrTooFast},
		{name: "expired", advance: DefaultTTL, want: ErrExpired},
		{name: "second use", advance: 4 * time.Second, reuse: true, want: ErrReplay},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			c := &clock{t: start}
			s := newService(t, c, nil)
			ch, err := s.Create()
			if err != nil {
				t.Fatal(err)
			}
			if ch.Algorithm != Algorithm || !strings.HasSuffix(ch.Salt, "&") {
				t.Fatalf("challenge = %+v", ch)
			}
			sol := solve(t, ch)
			c.t = start.Add(tc.advance)
			if tc.reuse {
				if err := s.Verify(sol); err != nil {
					t.Fatal(err)
				}
			}
			if got := s.Verify(sol); !errors.Is(got, tc.want) {
				t.Fatalf("Verify = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestMovedDigitAcrossSaltBoundary(t *testing.T) {
	t.Parallel()
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newService(t, c, nil)
	ch, err := s.Create()
	if err != nil {
		t.Fatal(err)
	}
	sol := solve(t, ch)
	c.t = c.t.Add(10 * time.Second)
	// Move the last digit of the salt into the number: the hash input is the
	// same only without the boundary, so every variant must fail.
	body := strings.TrimSuffix(ch.Salt, "&")
	moved := sol
	moved.Salt = body[:len(body)-1]
	moved.Number, _ = strconv.ParseInt(body[len(body)-1:]+strconv.FormatInt(sol.Number, 10), 10, 64)
	if err := s.Verify(moved); err == nil {
		t.Fatal("a salt with a moved digit verified")
	}
	unbounded := sol
	unbounded.Salt = body
	if err := s.Verify(unbounded); err == nil {
		t.Fatal("a salt without the boundary verified")
	}
}

func TestAudience(t *testing.T) {
	t.Parallel()
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	a := newService(t, c, nil)
	b := newService(t, c, func(cfg *Config) { cfg.Audience = "other.test" })
	ch, err := a.Create()
	if err != nil {
		t.Fatal(err)
	}
	c.t = c.t.Add(10 * time.Second)
	if err := b.Verify(solve(t, ch)); !errors.Is(err, ErrSignature) {
		t.Fatalf("Verify = %v, want %v", err, ErrSignature)
	}
}

func TestKeyRotation(t *testing.T) {
	t.Parallel()
	oldKey := bytes.Repeat([]byte("o"), 32)
	newKey := bytes.Repeat([]byte("n"), 32)
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	before := newService(t, c, func(cfg *Config) { cfg.Keys = [][]byte{oldKey} })
	after := newService(t, c, func(cfg *Config) { cfg.Keys = [][]byte{newKey, oldKey} })
	dropped := newService(t, c, func(cfg *Config) { cfg.Keys = [][]byte{newKey} })

	issuedOld, err := before.Create()
	if err != nil {
		t.Fatal(err)
	}
	issuedNew, err := after.Create()
	if err != nil {
		t.Fatal(err)
	}
	c.t = c.t.Add(10 * time.Second)
	if err := after.Verify(solve(t, issuedOld)); err != nil {
		t.Fatalf("the previous key must still verify: %v", err)
	}
	if err := dropped.Verify(solve(t, issuedOld)); !errors.Is(err, ErrSignature) {
		t.Fatalf("a dropped key verified: %v", err)
	}
	if err := before.Verify(solve(t, issuedNew)); !errors.Is(err, ErrSignature) {
		t.Fatalf("the new key signs only after the rotation: %v", err)
	}
}

func TestFullRecordAnswersBusy(t *testing.T) {
	t.Parallel()
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newService(t, c, func(cfg *Config) { cfg.Seen = NewMemorySeen(1); cfg.Rand = nil })
	first, err := s.Create()
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.Create()
	if err != nil {
		t.Fatal(err)
	}
	c.t = c.t.Add(10 * time.Second)
	if err := s.Verify(solve(t, first)); err != nil {
		t.Fatal(err)
	}
	if err := s.Verify(solve(t, second)); !errors.Is(err, ErrBusy) {
		t.Fatalf("Verify = %v, want %v", err, ErrBusy)
	}
	// The first entry stays unforgotten while it is unexpired.
	if err := s.Verify(solve(t, first)); !errors.Is(err, ErrReplay) {
		t.Fatalf("Verify = %v, want %v", err, ErrReplay)
	}
	// After the expiry the record has room again.
	c.t = c.t.Add(DefaultTTL)
	third, err := s.Create()
	if err != nil {
		t.Fatal(err)
	}
	c.t = c.t.Add(10 * time.Second)
	if err := s.Verify(solve(t, third)); err != nil {
		t.Fatal(err)
	}
}

func TestNewRefuses(t *testing.T) {
	t.Parallel()
	key := bytes.Repeat([]byte("k"), 32)
	tests := []struct {
		name string
		cfg  Config
	}{
		{"no audience", Config{Keys: [][]byte{key}}},
		{"no key", Config{Audience: "a"}},
		{"short key", Config{Audience: "a", Keys: [][]byte{[]byte("short")}}},
		{"negative difficulty", Config{Audience: "a", Keys: [][]byte{key}, MaxNumber: -1}},
		{"difficulty over the limit", Config{Audience: "a", Keys: [][]byte{key}, MaxNumber: MaxNumberLimit + 1}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if _, err := New(tc.cfg); err == nil {
				t.Fatal("New accepted the config")
			}
		})
	}
}
