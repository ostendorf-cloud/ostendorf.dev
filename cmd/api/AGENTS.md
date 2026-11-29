# cmd/api

`cmd/api`, `cmd/api/internal/content` and `internal/apiconfig` are the API of ostendorf.dev: two
HTTP handlers from govue's packages, no embedded frontend.

- The public handler serves one route, `GET /api/cv/{lang}` with `lang` `de` or `en`, and
  answers every other path with govue's JSON 404 (`api.NotFoundHandler`). Another method on
  the route answers a JSON 405 with `Allow: GET, HEAD`. The Ingress sends only `/api` here.
- The public chain is Recover, RequestID, the security headers, the HTTP metrics and the
  access log around the mux. There is no rate limit, no session and no CSRF protector.
- The admin handler serves health, readiness and metrics on the admin listener. It is reached
  only from inside the cluster, never through the chart's Ingress.
- `main.go` runs both listeners through `httpserver.RunAdmin`. `BeforeShutdown` calls
  `health.Drain`, so readiness fails before the server stops accepting connections.
- `internal/apiconfig` reads `ADDR`, `ADMIN_ADDR`, `LOG_LEVEL`, `TRUSTED_PROXIES`,
  `ALLOW_PLAIN_HTTP` and the three `CVD_` variables once and reports every problem together.
  It holds no secret.
- The API does not count page views. Umami counting lives in `cmd/frontend`.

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
  certificates only: every entry of another type, `experience` among it, is dropped, and a
  skill left with none encodes `evidence` as `null`, as one that had none from `cvd`.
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
