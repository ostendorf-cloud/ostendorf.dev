// SPDX-License-Identifier: Apache-2.0

package clientip

import (
	"net/http"
	"net/netip"
	"testing"
)

func TestResolve(t *testing.T) {
	t.Parallel()
	trusted, err := ParseCIDRs("10.0.0.0/8, 192.168.1.5")
	if err != nil {
		t.Fatal(err)
	}
	tests := []struct {
		name   string
		trust  []netip.Prefix
		remote string
		xff    []string
		want   string
	}{
		{"no proxy trusted ignores the header", nil, "203.0.113.9:1234", []string{"1.2.3.4"}, "203.0.113.9"},
		{"untrusted peer ignores the header", trusted, "203.0.113.9:1234", []string{"1.2.3.4"}, "203.0.113.9"},
		{"trusted peer takes the rightmost untrusted", trusted, "10.1.2.3:80", []string{"6.6.6.6, 203.0.113.7, 10.9.9.9"}, "203.0.113.7"},
		{"forged entries on the left do not count", trusted, "10.1.2.3:80", []string{"6.6.6.6", "203.0.113.7"}, "203.0.113.7"},
		{"only trusted entries gives the leftmost", trusted, "10.1.2.3:80", []string{"10.2.2.2"}, "10.2.2.2"},
		{"garbage entry stops the walk", trusted, "10.1.2.3:80", []string{"203.0.113.7, nonsense"}, "10.1.2.3"},
		{"no header gives the peer", trusted, "10.1.2.3:80", nil, "10.1.2.3"},
		{"ipv6 peer", trusted, "[2001:db8::1]:443", nil, "2001:db8::1"},
		{"mapped ipv4", trusted, "[::ffff:203.0.113.9]:443", nil, "203.0.113.9"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			r := &http.Request{RemoteAddr: tc.remote, Header: http.Header{}}
			for _, v := range tc.xff {
				r.Header.Add("X-Forwarded-For", v)
			}
			if got := NewResolver(tc.trust).Resolve(r).String(); got != tc.want {
				t.Fatalf("Resolve = %s, want %s", got, tc.want)
			}
		})
	}
}

func TestParseCIDRs(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		raw     string
		want    int
		wantErr bool
	}{
		{"empty", "", 0, false},
		{"list", "10.0.0.0/8,fd00::/8", 2, false},
		{"single address", "10.0.0.1", 1, false},
		{"not an address", "banana", 0, true},
		{"not a prefix", "10.0.0.0/99", 0, true},
		{"zero bits", "0.0.0.0/0", 0, true},
		{"covers a family together", "0.0.0.0/1,128.0.0.0/1", 0, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := ParseCIDRs(tc.raw)
			if (err != nil) != tc.wantErr || len(got) != tc.want {
				t.Fatalf("ParseCIDRs = %v, %v", got, err)
			}
		})
	}
}

func TestKey(t *testing.T) {
	t.Parallel()
	tests := []struct{ addr, want string }{
		{"203.0.113.9", "203.0.113.9"},
		{"::ffff:203.0.113.9", "203.0.113.9"},
		{"2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"},
		{"2001:db8:1:2:ffff::1", "2001:db8:1:2::/64"},
	}
	for _, tc := range tests {
		if got := Key(netip.MustParseAddr(tc.addr)); got != tc.want {
			t.Errorf("Key(%s) = %s, want %s", tc.addr, got, tc.want)
		}
	}
	if got := Key(netip.Addr{}); got != "invalid" {
		t.Errorf("Key(zero) = %s", got)
	}
}
