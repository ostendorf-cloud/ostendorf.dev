# cmd/api

`cmd/api`, `cmd/api/internal/content` and `internal/apiconfig` are the API of ostendorf.dev: two
HTTP handlers from govue's packages, no embedded frontend.

- The public handler serves `GET /api/cv/{lang}` with `lang` `de` or `en`, and the two contact
  routes below. It answers every other path with govue's JSON 404 (`api.NotFoundHandler`).
  Another method on the cv route answers a JSON 405 with `Allow: GET, HEAD`. The Ingress sends
  only `/api` here.
- The public chain is Recover, RequestID, the security headers, the HTTP metrics and the
  access log around the mux. The contact routes add a per client rate limit. There is no
  session, no cookie and no CSRF protector.
- The metrics handler serves health, readiness and metrics on the metrics listener (`:9090`). It
  is reached only from inside the cluster, never through the chart's Ingress.
- `main.go` runs both listeners through `httpserver.RunMetrics`. `BeforeShutdown` calls
  `health.Drain`, so readiness fails before the server stops accepting connections.
- `internal/apiconfig` reads `ADDR`, `METRICS_ADDR`, `LOG_LEVEL`, `TRUSTED_PROXIES`,
  `ALLOW_PLAIN_HTTP`, `SITE_URL`, the three `CVD_` variables and the contact variables below
  once and reports every problem together. The contact secrets are read through their `_FILE`
  twins in the chart.
- The API does not count page views. Umami counting lives in `cmd/frontend`.

## The contact form

`contact.go` mounts govue's `contact` handlers: `GET /api/v1/contact/challenge` and
`POST /api/v1/contact`. The site holds no contact code of its own, only the wiring. The
imports are govue's `contact`, `pow`, `mail`, `ratelimit` and `middleware`, and the Vue
`GovueContactForm` in `web/`.

- The routes are stateless: no session, no cookie, no CSRF token. The protection is govue's:
  origin check, strict JSON content type, honeypot, per client limit, validation, a signed
  single use proof of work bound to the host of `SITE_URL`, a global mail ceiling and a send
  timeout of 10 seconds.
- `CONTACT_TO` is required and has no default: it is the operator's own address. A missing or
  blank value stops the start, and the error names the variable. Tests use an address on
  `example.org`.
- Variables: `SITE_URL` (default `https://ostendorf.dev`), `CONTACT_FROM`,
  `SMTP_HOST`, `SMTP_PORT` (587 is STARTTLS, 465 implicit TLS), `SMTP_USERNAME`,
  `SMTP_PASSWORD`, `CHALLENGE_KEY` (hex, at least 32 bytes) and `CHALLENGE_KEY_PREVIOUS` for a
  rotation. The three secrets and the previous key have a `_FILE` twin.
- Limits, each a burst and a period: `RATE_LIMIT_*` (every request of a client, in front of the
  contact routes), `CHALLENGE_RATE_LIMIT_*`, `CONTACT_RATE_LIMIT_*` and `MAIL_RATE_LIMIT_*`.
  The defaults are govue's, and the general limit is 120 per minute.
- Without a key or without `SMTP_HOST` the submission answers 503 `not_configured` and the
  challenge route does so without a key. The API still starts and stays ready. Startup logs one
  warning from govue.
- The environment never selects an unencrypted SMTP connection, and this site's code never
  does either. A compose run therefore has no mail sink and delivers no mail without a real
  mail server. The tests use a fake `mail.Sender` instead.
- The form requires the consent box, so a submission without it is a field error.
- Every limiter and the replay set of solved challenges live in this process. The chart
  therefore runs exactly one replica and a `Recreate` strategy, and refuses more.
- The sender is wrapped once with govue's `metrics.WrapSender` on the registry that `/metrics`
  serves. `mail_messages_total{result}` counts `ok`, `error` and `refused`, and the three series
  exist at zero. A missing mail server leaves the sender nil and unwrapped, so govue still
  answers 503 `not_configured` and no mail series exists.
- Tests run the real chain with a fake `mail.Sender` and a fake clock, through the
  `withMailSender` and `withClock` options of `newApp`.

## The cv data

ADR 0001 is the policy. `cmd/api/internal/content` reads the cv document from `cvd` through
the public client of the `cv` module (`github.com/ostendorf-cloud/cv/client`, a pseudo version
until `cv` tags a release). It is the only code that talks to `cvd`.

- `CVD_URL` is optional and has no default: `cvd` may be reachable only inside the operator's
  network. Without it the API starts, makes no call and logs that no `cvd` is configured.
  `CVD_CACHE_TTL` (default 5m, 1s to 24h) and `CVD_TIMEOUT` (default 5s, 1s to 30s) are
  validated either way. None is a secret and `cvd` takes no token.
- The store keeps one copy per language and reads on a request, never at start and never on a
  timer. An expired copy is served while one shared refresh runs. A failed read keeps the last
  good copy and waits 30 seconds before the next call, per language.
- `cv.go` serves the route. It answers the part of the document this site shows, which is
  `projects`, `skills`, `skill_categories`, `tools` and `certificates` with `schema_version`
  and `language`. The experience, the contact data, the references and the rest of the
  document are never served from here. A skill's evidence is served for projects and
  certificates only: every entry of another type, `experience` among it, is dropped. A skill's
  `evidence` is always a list, empty when nothing is left.
- Without `CVD_URL` the route answers 503 with code `not_configured` and no `Retry-After`,
  since a retry cannot help. `/healthz` and `/readyz` stay 200.
- With a `cvd` but without any copy the route answers the 503 placeholder: the JSON error
  shape with code `unavailable` and `Retry-After: 30`. The store logs the failed read once, so
  the route logs no second error line. Readiness never depends on `cvd`.
- The route answers JSON only. The PDF that `cvd` also serves is not used by this site.
- A change in `cv` reaches the site after the cache lifetime, not after a rebuild.

## No frontend dependency

`cmd/api` embeds nothing. `task build:api` declares no frontend dependency, on purpose,
and `cmd/api`'s own test fails when it gains a `go:embed` directive or imports `embed`.
