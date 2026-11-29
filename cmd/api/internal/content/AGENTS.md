# content

`cmd/api/internal/content` holds the cv document the API serves. It reads the document from
`cvd` at runtime through the public client of the `cv` module
(`github.com/ostendorf-cloud/cv/client`, a pseudo version until `cv` tags a release).

- `store.go` is the `Store`: one cached copy per language, `de` and `en`. ADR 0001 is the
  policy.
  - A request that finds a fresh copy reads no network.
  - After `CVD_CACHE_TTL` the next request starts one shared refresh and gets the old copy.
  - A request with no copy waits for the read, bounded by `CVD_TIMEOUT`.
  - A failed read sets a 30s gap for that language and keeps the last good copy.
  - A refresh sends `If-None-Match`, and a `304` renews the copy without a new body.
  - No copy at all returns `ErrUnavailable`, which `cmd/api` turns into a 503 `unavailable`.
  - A store with no source returns `ErrNotConfigured`, which wraps `ErrUnavailable`. `cmd/api`
    turns it into a 503 `not_configured`.
- `wire.go` builds the `Store` from `apiconfig.CVD`: one cv client per language, one shared
  HTTP client. A test passes a fake transport. A nil URL builds an empty store and no client.
- Readiness never depends on `cvd`. Nothing here runs on a timer, and nothing reads `cvd` at
  start.
- The store sends no token and no visitor data. `docs/analytics.md` records what the call
  carries, and the privacy text says so.
- Tests use a fake `Source` and an injected clock. No test calls a real `cvd`.
