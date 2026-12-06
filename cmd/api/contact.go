package main

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/prometheus/client_golang/prometheus"

	"github.com/ostendorf-cloud/govue/clientip"
	"github.com/ostendorf-cloud/govue/contact"
	"github.com/ostendorf-cloud/govue/mail"
	"github.com/ostendorf-cloud/govue/metrics"
	"github.com/ostendorf-cloud/govue/middleware"
	"github.com/ostendorf-cloud/govue/pow"
	"github.com/ostendorf-cloud/govue/ratelimit"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/apiconfig"
)

// The contact routes are govue's defaults: GovueContactForm posts to /contact
// and fetches /contact/challenge below the client's /api/v1.
const (
	contactPath          = "/api/v1/contact"
	contactChallengePath = "/api/v1/contact/challenge"
)

// contactSendTimeout bounds one send. It keeps httpserver's read timeout (15
// seconds) plus the send below its write timeout (30 seconds), and the send
// below its shutdown timeout (20 seconds), as govue's contact package asks.
const contactSendTimeout = 10 * time.Second

// maxRateLimitKeys bounds the client addresses the general rate limiter
// tracks at once.
const maxRateLimitKeys = 100_000

// errContactSettings is returned for a Config that was not built by
// apiconfig.Load: the contact form needs the site origin and both addresses.
var errContactSettings = errors.New("contact form needs SiteURL, To and From")

// contactOptions are the seams a test replaces: the mail sender and the clock
// of the proof of work and the contact handlers.
type contactOptions struct {
	sender mail.Sender
	now    func() time.Time
}

// contactHandlers builds govue's contact handlers from cfg. A missing key or a
// missing SMTP host is no error: both routes then answer 503 not_configured
// and the API still starts. A sender in opts replaces the SMTP sender. The
// sender, whichever it is, counts its mail in mail_messages_total in registry.
func contactHandlers(cfg apiconfig.Config, logger *slog.Logger, resolver *clientip.Resolver, registry prometheus.Registerer, opts contactOptions) (*contact.Handler, error) {
	if cfg.SiteURL == nil || cfg.Contact.To == nil || cfg.Contact.From == nil {
		return nil, errContactSettings
	}

	var service *pow.Service
	if len(cfg.Contact.ChallengeKey) > 0 {
		// The first key signs, every key verifies: a challenge issued just
		// before CHALLENGE_KEY was rotated still verifies while
		// CHALLENGE_KEY_PREVIOUS names the key it was issued under.
		keys := [][]byte{cfg.Contact.ChallengeKey}
		if len(cfg.Contact.ChallengeKeyPrevious) > 0 {
			keys = append(keys, cfg.Contact.ChallengeKeyPrevious)
		}
		var err error
		// The audience is the site's host name, so a challenge another site
		// signed with the same key is refused.
		service, err = pow.New(pow.Config{Audience: cfg.SiteURL.Hostname(), Keys: keys, Now: opts.now})
		if err != nil {
			return nil, fmt.Errorf("contact proof of work: %w", err)
		}
	}

	// sender stays a nil interface, never a typed nil pointer, so govue sees
	// the missing mail server and answers 503 not_configured.
	sender := opts.sender
	if sender == nil && cfg.Contact.SMTP != nil {
		smtp, err := mail.NewSMTP(*cfg.Contact.SMTP)
		if err != nil {
			return nil, fmt.Errorf("contact smtp: %w", err)
		}
		sender = smtp
	}
	// Wrapped once, and only a real sender: wrapping nil would hide the
	// missing mail server from govue behind a non nil interface.
	if sender != nil {
		sender = metrics.WrapSender(registry, sender)
	}

	handlers, err := contact.New(contact.Config{
		PoW:    service,
		Sender: sender,
		// The envelope is fixed by the site and never comes from a request.
		From: cfg.Contact.From.String(),
		To:   []string{cfg.Contact.To.String()},
		// Every limiter lives in this process, so the chart keeps one replica.
		Limiter:          ratelimit.New(cfg.Contact.Submit.Burst, cfg.Contact.Submit.Per, contact.MaxLimiterKeys),
		MailLimiter:      ratelimit.New(cfg.Contact.Mail.Burst, cfg.Contact.Mail.Per, 1),
		ChallengeLimiter: ratelimit.New(cfg.Contact.Challenge.Burst, cfg.Contact.Challenge.Per, contact.MaxLimiterKeys),
		ClientIP:         resolver,
		// The site's own origin is trusted explicitly, so a page served at
		// SITE_URL may post even when a proxy rewrote the Host header.
		TrustedOrigins: []string{cfg.SiteURL.Scheme + "://" + cfg.SiteURL.Host},
		Logger:         logger,
		// The form shows the consent box, so a submission without a ticked
		// box is a field error.
		RequireConsent: true,
		SendTimeout:    contactSendTimeout,
		Now:            opts.now,
	})
	if err != nil {
		return nil, fmt.Errorf("contact handlers: %w", err)
	}
	return handlers, nil
}

// registerContact mounts govue's two contact routes behind the general rate
// limit. The form is stateless: no session to read, no CSRF token to check and
// no cookie to set. The handlers check the origin themselves, and each has its
// own per client limit inside. The outer chain (security headers, metrics,
// access log) still applies.
func registerContact(mux *http.ServeMux, handlers *contact.Handler, cfg apiconfig.Config, resolver *clientip.Resolver) error {
	limit, err := middleware.NewRateLimit(middleware.RateLimitConfig{
		Limiter:  ratelimit.New(cfg.RateLimit.Burst, cfg.RateLimit.Per, maxRateLimitKeys),
		ClientIP: resolver,
	})
	if err != nil {
		return fmt.Errorf("contact rate limit: %w", err)
	}
	mux.Handle("GET "+contactChallengePath, middleware.Chain(handlers.Challenge(), limit.Middleware))
	mux.Handle("POST "+contactPath, middleware.Chain(handlers.Submit(), limit.Middleware))
	return nil
}
