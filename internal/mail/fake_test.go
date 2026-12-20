// SPDX-License-Identifier: Apache-2.0

package mail

import (
	"bufio"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"io"
	"math/big"
	"net"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

// received is what the fake server saw in one session.
type received struct {
	from  string
	rcpts []string
	data  string
	auth  string
	tls   bool
}

type fakeOptions struct {
	startTLS bool // offer STARTTLS
	implicit bool // speak TLS from the first byte
	auth     bool // offer AUTH PLAIN
	hang     bool // answer the greeting never
	failRcpt bool // refuse RCPT with 550
}

type fakeServer struct {
	t        *testing.T
	ln       net.Listener
	opts     fakeOptions
	cert     tls.Certificate
	pool     *x509.CertPool
	mu       sync.Mutex
	sessions []received
}

func newFakeServer(t *testing.T, opts fakeOptions) *fakeServer {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		Subject:      pkix.Name{CommonName: "localhost"},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		DNSNames:     []string{"localhost"},
		IsCA:         true,

		BasicConstraintsValid: true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	leaf, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatal(err)
	}
	pool := x509.NewCertPool()
	pool.AddCert(leaf)

	var lc net.ListenConfig
	ln, err := lc.Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s := &fakeServer{t: t, ln: ln, opts: opts, cert: tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}, pool: pool}
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			wg.Add(1)
			go func() {
				defer wg.Done()
				s.serve(conn)
			}()
		}
	}()
	t.Cleanup(func() {
		_ = ln.Close()
		wg.Wait()
	})
	return s
}

func (s *fakeServer) port() int {
	_, p, _ := net.SplitHostPort(s.ln.Addr().String())
	n, _ := strconv.Atoi(p)
	return n
}

func (s *fakeServer) got() []received {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]received(nil), s.sessions...)
}

func (s *fakeServer) serve(conn net.Conn) {
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
	if s.opts.hang {
		// Hold the connection until the client gives up.
		buf := make([]byte, 1)
		_, _ = conn.Read(buf)
		return
	}
	cfg := &tls.Config{Certificates: []tls.Certificate{s.cert}, MinVersion: tls.VersionTLS12}
	var sess received
	if s.opts.implicit {
		conn = tls.Server(conn, cfg)
		sess.tls = true
	}
	r := bufio.NewReader(conn)
	say := func(line string) { _, _ = io.WriteString(conn, line+"\r\n") }
	say("220 fake ESMTP")
	for {
		line, err := r.ReadString('\n')
		if err != nil {
			break
		}
		line = strings.TrimRight(line, "\r\n")
		verb, arg, _ := strings.Cut(line, " ")
		switch strings.ToUpper(verb) {
		case "EHLO":
			say("250-fake")
			if s.opts.startTLS && !sess.tls {
				say("250-STARTTLS")
			}
			if s.opts.auth {
				say("250-AUTH PLAIN")
			}
			say("250 8BITMIME")
		case "STARTTLS":
			say("220 go ahead")
			conn = tls.Server(conn, cfg)
			r = bufio.NewReader(conn)
			sess.tls = true
		case "AUTH":
			_, payload, _ := strings.Cut(arg, " ")
			raw, _ := base64.StdEncoding.DecodeString(payload)
			sess.auth = strings.ReplaceAll(string(raw), "\x00", "|")
			say("235 ok")
		case "MAIL":
			sess.from = arg
			say("250 ok")
		case "RCPT":
			if s.opts.failRcpt {
				say("550 no such user")
				continue
			}
			sess.rcpts = append(sess.rcpts, arg)
			say("250 ok")
		case "DATA":
			say("354 go on")
			var data strings.Builder
			for {
				l, err := r.ReadString('\n')
				if err != nil || l == ".\r\n" {
					break
				}
				data.WriteString(l)
			}
			sess.data = data.String()
			say("250 queued")
		case "QUIT":
			// Record before the client can see the reply, so a test that reads right after
			// Send returns finds the session.
			s.mu.Lock()
			s.sessions = append(s.sessions, sess)
			s.mu.Unlock()
			say("221 bye")
			return
		default:
			say("250 ok")
		}
	}
}
