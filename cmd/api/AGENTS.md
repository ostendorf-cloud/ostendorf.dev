# cmd/api

`cmd/api` and `internal/apiconfig` are the API of ostendorf.dev: two HTTP handlers from
govue's packages, no embedded frontend.

- The API has no endpoint yet. The public handler answers every path with govue's JSON 404
  (`api.NotFoundHandler`). The Ingress sends only `/api` here.
- The public chain is Recover, RequestID, the security headers, the HTTP metrics and the
  access log around the mux. There is no rate limit, no session and no CSRF protector.
- The admin handler serves health, readiness and metrics on the admin listener. It is reached
  only from inside the cluster, never through the chart's Ingress.
- `main.go` runs both listeners through `httpserver.RunAdmin`. `BeforeShutdown` calls
  `health.Drain`, so readiness fails before the server stops accepting connections.
- `internal/apiconfig` reads `ADDR`, `ADMIN_ADDR`, `LOG_LEVEL`, `TRUSTED_PROXIES` and
  `ALLOW_PLAIN_HTTP` once and reports every problem together. It holds no secret.
- The API does not count page views. Umami counting lives in `cmd/frontend`.

## No frontend dependency

`cmd/api` embeds nothing. `task build:api` declares no frontend dependency, on purpose,
and `cmd/api`'s own test fails when it gains a `go:embed` directive or imports `embed`.
