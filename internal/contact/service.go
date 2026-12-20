// SPDX-License-Identifier: Apache-2.0

package contact

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"sync"
	"time"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/clientip"
	mailer "github.com/ostendorf-cloud/ostendorf.dev/internal/mail"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/pow"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/problem"
	"github.com/ostendorf-cloud/ostendorf.dev/internal/ratelimit"
)

// Subject is the fixed subject of every mail. No visitor text is in a header.
const Subject = "Contact form ostendorf.dev"

// MaxBodyBytes is the cap of a submission body.
const MaxBodyBytes int64 = 32 << 10

// DefaultSendTimeout bounds one send.
const DefaultSendTimeout = mailer.DefaultTimeout

// warnEvery spaces the warning that the mail ceiling is reached.
const warnEvery = time.Minute

// mailKey is the one key of the global mail limiter.
const mailKey = "mail"

// Metrics counts what the form does. Labels hold stable codes only.
type Metrics interface {
	ChallengeIssued()
	// Submission counts a submission by result: "sent", "honeypot" or a problem code.
	Submission(result string)
	MailSent(ok bool)
	Honeypot()
}

type noMetrics struct{}

func (noMetrics) ChallengeIssued()  {}
func (noMetrics) Submission(string) {}
func (noMetrics) MailSent(bool)     {}
func (noMetrics) Honeypot()         {}

// Config configures a [Service]. Every limiter is per process.
type Config struct {
	// PoW issues and verifies the challenges. Nil means the form is off.
	PoW *pow.Service
	// Sender sends the mail. Nil means the form is off.
	Sender mailer.Sender
	// From is the fixed sender and To the fixed recipient. Neither comes from a request.
	From, To string
	// Origin is the only origin a submission may have, scheme and host.
	Origin string

	// ChallengeLimiter, SubmitLimiter and MailLimiter are required.
	ChallengeLimiter *ratelimit.Limiter
	SubmitLimiter    *ratelimit.Limiter
	MailLimiter      *ratelimit.Limiter
	// ClientIP resolves the client address. Nil trusts no proxy header.
	ClientIP *clientip.Resolver

	// Logger receives the log lines: codes, stages and type names, never
	// visitor data. Nil means slog.Default.
	Logger  *slog.Logger
	Metrics Metrics
	// SendTimeout bounds a send. Zero means [DefaultSendTimeout].
	SendTimeout time.Duration
	// Now is the clock. Nil means time.Now.
	Now func() time.Time
}

// Service implements the operations of the contact form.
type Service struct {
	cfg        Config
	configured bool
	logger     *slog.Logger
	metrics    Metrics

	mu       sync.Mutex
	lastWarn time.Time
}

var _ gen.StrictServerInterface = (*Service)(nil)

// New validates cfg. A missing PoW or Sender is not an error: both routes
// answer not_configured. A bad From or To is an error.
func New(cfg Config) (*Service, error) {
	if cfg.ChallengeLimiter == nil || cfg.SubmitLimiter == nil || cfg.MailLimiter == nil {
		return nil, errors.New("contact: the limiters are required")
	}
	s := &Service{cfg: cfg, logger: cfg.Logger, metrics: cfg.Metrics}
	if s.logger == nil {
		s.logger = slog.Default()
	}
	if s.metrics == nil {
		s.metrics = noMetrics{}
	}
	if s.cfg.ClientIP == nil {
		s.cfg.ClientIP = clientip.NewResolver(nil)
	}
	if s.cfg.SendTimeout <= 0 {
		s.cfg.SendTimeout = DefaultSendTimeout
	}
	if s.cfg.Now == nil {
		s.cfg.Now = time.Now
	}
	if cfg.Sender != nil && cfg.From != "" && cfg.To != "" {
		// A dry run with the fixed envelope, so a bad setting fails at start.
		if _, err := mailer.Build(mailer.Message{From: cfg.From, To: []string{cfg.To}, Subject: Subject, Body: "x"}); err != nil {
			return nil, fmt.Errorf("contact: envelope: %w", err)
		}
	}
	s.configured = cfg.PoW != nil && cfg.Sender != nil && cfg.From != "" && cfg.To != ""
	return s, nil
}

// Configured reports whether the form has everything it needs.
func (s *Service) Configured() bool { return s.configured }

type peerKey struct{}

// Gate wraps the handler of the two routes. Before the generated code reads
// anything it answers: not_configured, origin_refused, unsupported_media_type
// and too_large. It also stores the client key for the rate limit.
func (s *Service) Gate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost && !s.configured {
			s.refuse(w, r, problem.New(problem.NotConfigured, "The contact form is not available"))
			return
		}
		if r.Method == http.MethodPost && r.URL.Path == "/v1/contact-messages" {
			if err := s.checkMessageRequest(w, r); err != nil {
				s.refuse(w, r, err)
				return
			}
		}
		key := clientip.Key(s.cfg.ClientIP.Resolve(r))
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), peerKey{}, key)))
	})
}

func (s *Service) refuse(w http.ResponseWriter, r *http.Request, e *problem.Error) {
	s.logger.DebugContext(r.Context(), "contact request refused", "code", e.Code, "status", e.Status)
	problem.Write(w, e)
}

func (s *Service) checkMessageRequest(w http.ResponseWriter, r *http.Request) *problem.Error {
	if r.Header.Get("Origin") != s.cfg.Origin {
		return problem.New(problem.OriginRefused, "Origin refused")
	}
	if mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || mt != "application/json" {
		return problem.New(problem.UnsupportedMediaType, "The content type must be application/json")
	}
	// Read the body here, so a too large body gets its own code and the later
	// steps read from memory.
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxBodyBytes))
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return problem.New(problem.TooLarge, "The request is too large")
		}
		return problem.New(problem.InvalidRequest, "The request body could not be read")
	}
	r.Body = io.NopCloser(bytes.NewReader(body))
	return nil
}

func (s *Service) client(ctx context.Context) string {
	key, _ := ctx.Value(peerKey{}).(string)
	return key
}

// CreateContactChallenge issues a challenge.
func (s *Service) CreateContactChallenge(ctx context.Context, _ gen.CreateContactChallengeRequestObject) (gen.CreateContactChallengeResponseObject, error) {
	if !s.configured {
		return nil, problem.New(problem.NotConfigured, "The contact form is not available")
	}
	if ok, wait := s.cfg.ChallengeLimiter.Take(s.client(ctx)); !ok {
		e := problem.New(problem.RateLimited, "Too many requests")
		e.RetryAfter = wait
		return nil, e
	}
	c, err := s.cfg.PoW.Create()
	if err != nil {
		e := problem.New(problem.InternalError, "Internal error")
		e.Err = fmt.Errorf("contact: challenge: %w", err)
		return nil, e
	}
	s.metrics.ChallengeIssued()
	return gen.CreateContactChallenge201JSONResponse{
		Algorithm: gen.ContactChallengeAlgorithm(c.Algorithm),
		Challenge: c.Challenge,
		MaxNumber: c.MaxNumber,
		Salt:      c.Salt,
		Signature: c.Signature,
	}, nil
}

// CreateContactMessage checks a submission and sends the mail. It checks, in
// this order: the honeypot, the per client limit, the fields and the consent
// box, the proof of work, the global mail ceiling. Then it sends.
func (s *Service) CreateContactMessage(ctx context.Context, request gen.CreateContactMessageRequestObject) (gen.CreateContactMessageResponseObject, error) {
	resp, err := s.submit(ctx, request.Body)
	switch {
	case err == nil:
	case errors.Is(err, errHoneypot):
		// The honeypot answers like a success and does nothing.
		s.metrics.Honeypot()
		s.metrics.Submission("honeypot")
		return resp, nil
	default:
		s.metrics.Submission(problem.As(err).Code)
		return nil, err
	}
	s.metrics.Submission("sent")
	return resp, nil
}

var errHoneypot = errors.New("honeypot")

func (s *Service) submit(ctx context.Context, body *gen.ContactMessage) (gen.CreateContactMessageResponseObject, error) {
	receipt := gen.CreateContactMessage201JSONResponse{Status: gen.ContactReceiptStatus("sent")}
	if body == nil {
		return nil, problem.New(problem.InvalidRequest, "The request body is missing")
	}
	if !s.configured {
		return nil, problem.New(problem.NotConfigured, "The contact form is not available")
	}
	if body.Website != nil && *body.Website != "" {
		return receipt, errHoneypot
	}
	if ok, wait := s.cfg.SubmitLimiter.Take(s.client(ctx)); !ok {
		e := problem.New(problem.RateLimited, "Too many requests")
		e.RetryAfter = wait
		return nil, e
	}
	req := Request{
		Name: body.Name, Email: body.Email, Message: body.Message, Consent: body.Consent,
		Received: s.cfg.Now().Round(0),
	}
	if body.Language != nil {
		req.Language = string(*body.Language)
	}
	req = Normalize(req)
	fields := Validate(req)
	if !req.Consent {
		if fields == nil {
			fields = map[string]string{}
		}
		fields[FieldConsent] = CodeConsentRequired
	}
	if fields != nil {
		e := problem.New(problem.ValidationFailed, "Some fields are invalid")
		e.Fields = fields
		return nil, e
	}
	if body.Proof == nil {
		return nil, problem.New(problem.PowRequired, "A proof of work is required")
	}
	if err := s.cfg.PoW.Verify(pow.Solution{
		Algorithm: string(body.Proof.Algorithm),
		Challenge: body.Proof.Challenge,
		Number:    body.Proof.Number,
		Salt:      body.Proof.Salt,
		Signature: body.Proof.Signature,
	}); err != nil {
		return nil, powProblem(err)
	}
	if ok, wait := s.cfg.MailLimiter.Take(mailKey); !ok {
		s.warnCeiling(ctx)
		e := problem.New(problem.MailLimit, "The form is busy, try again later")
		e.RetryAfter = wait
		return nil, e
	}
	msg := mailer.Message{
		From: s.cfg.From, To: []string{s.cfg.To}, ReplyTo: req.Email,
		Subject: Subject, Body: LabelsFor(req.Language).Body(req),
	}
	// The visitor leaving does not cancel a send that may be on the wire. The timeout ends it.
	sendCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), s.cfg.SendTimeout)
	defer cancel()
	if err := s.cfg.Sender.Send(sendCtx, msg); err != nil {
		s.metrics.MailSent(false)
		e := problem.New(problem.SendFailed, "The message could not be sent")
		e.Err = safeCause(err)
		return nil, e
	}
	s.metrics.MailSent(true)
	return receipt, nil
}

func powProblem(err error) *problem.Error {
	switch {
	case errors.Is(err, pow.ErrExpired):
		return problem.New(problem.PowExpired, "The challenge expired")
	case errors.Is(err, pow.ErrTooFast):
		return problem.New(problem.PowTooFast, "The challenge was solved too fast")
	case errors.Is(err, pow.ErrReplay):
		return problem.New(problem.PowReplay, "The challenge was used before")
	case errors.Is(err, pow.ErrBusy):
		return problem.New(problem.PowBusy, "The form is busy, try again later")
	default:
		return problem.New(problem.PowInvalid, "The proof of work is invalid")
	}
}

// loggedCause is a cause whose text is safe for a log line. Only this package
// builds one, from fixed text and type names.
type loggedCause string

func (c loggedCause) Error() string { return string(c) }

// safeCause describes a send error for a log: the stage and the code of an
// SMTP error, a fixed text for a known sentinel, and for any other error the
// type name only, because a custom sender's error can hold the address.
func safeCause(err error) (cause error) {
	defer func() {
		if recover() != nil {
			cause = loggedCause(fmt.Sprintf("send failed with %T", err))
		}
	}()
	var me *mailer.Error
	switch {
	case errors.As(err, &me) && me != nil:
		return loggedCause(fmt.Sprintf("mail: smtp stage %s code %d", me.Stage, me.Code))
	case errors.Is(err, mailer.ErrInvalid):
		return loggedCause(mailer.ErrInvalid.Error())
	case errors.Is(err, mailer.ErrNoStartTLS):
		return loggedCause(mailer.ErrNoStartTLS.Error())
	case errors.Is(err, mailer.ErrNoAuth):
		return loggedCause(mailer.ErrNoAuth.Error())
	case errors.Is(err, context.DeadlineExceeded):
		return loggedCause("send timed out")
	}
	return loggedCause(fmt.Sprintf("send failed with %T", err))
}

// warnCeiling logs that the mail ceiling is reached, at most once a minute.
func (s *Service) warnCeiling(ctx context.Context) {
	s.mu.Lock()
	now := s.cfg.Now()
	due := s.lastWarn.IsZero() || now.Sub(s.lastWarn) >= warnEvery
	if due {
		s.lastWarn = now
	}
	s.mu.Unlock()
	if due {
		s.logger.WarnContext(ctx, "global mail ceiling reached, submissions are refused")
	}
}
