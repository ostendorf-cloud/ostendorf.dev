# cmd/frontend

`cmd/frontend` and `internal/frontendconfig` are the frontend image of ostendorf.dev: govue's
`frontend` package serving the prerendered Vue application. The API is `cmd/api`.

## What is here

- `embed.go` embeds `dist/`: Vite's build with the prerender output written into it. It sits
  under `cmd/` because `go:embed` resolves relative to the file holding the directive.
- `site.go` builds govue's `frontend.Server`: languages `en` and `de` with `en` as the default,
  the security headers, the page rate limit, the access log and page view counting.
- `main.go` runs the public and the metrics listener through govue's `Server.Run` and closes the
  analytics client on shutdown.
- `internal/frontendconfig` reads the frontend's environment once and reports every problem
  together. `SITE_URL` only names the host page views are reported under. The pages, the
  sitemap and `robots.txt` carry the origin the build was made with (`VITE_SITE_URL`).
- `internal/embedfs` fails a missing `dist` at startup, not at the first request.
- The frontend holds no secret: no session, no OIDC, no CSRF and no form exist yet.

## Operator facts

- `internal/frontendconfig` loads the operator with govue's `operator.Load`. A missing or
  placeholder value stops the start, and the error names the variable, never its value.
- `web/scripts/prerender.ts` writes `<meta name="operator" content="__OSTENDORF_DEV_OPERATOR__">`
  into every page. `newServer` replaces that placeholder with the escaped JSON of the operator
  in every HTML file under `en/` and `de/` (`Operator.Inject`). The build holds no fact.
- The browser reads the meta tag in `web/src/main.ts`. Without JavaScript the facts are absent,
  which is a known gap.
- The 429 page of the rate limit names the operator's email, escaped for HTML.
- Tests use the fixture operator in `site_test.go`. `operator_test.go` covers injection on
  every page, escaping and the refusal to start.

## Routing

- Every page is served under `/en/` and `/de/`, from the route table in `internal/routes`.
- `/` and the legal paths redirect to the visitor's language. govue's `language.HandleLegal`
  does that for `/imprint`, `/privacy` and the German aliases. The site has no terms, so
  `/terms` and `/agb` stay 404.
- `/api` is not served here. In a cluster the Ingress sends it to `cmd/api`. In compose,
  `FRONTEND_DEV_API_PROXY` forwards it. The variable is for development only, and the chart
  never sets it.

## Page views

- Counting is govue's `analytics` package, adopted as is. Config is `UMAMI_URL`,
  `UMAMI_WEBSITE_ID` and `TRUSTED_PROXIES`.
- The access log carries the route pattern only, never the path or the query, and no user
  agent. `docs/analytics.md` states what is counted and logged, and is the source of the
  privacy text.
- govue's `frontend` owns the middleware chain, the access log and the analytics middleware
  included. `site.go` passes configuration only and wraps the server in no middleware of its
  own, or the route pattern could be lost and nothing counted.

## Tests over the build

- The tests read the real `dist/`, not the source that produced it, so run them through
  `task test:go`, which builds the frontend first.
- `build_test.go` checks the prerendered output against `internal/routes`, the theme pin, the
  indexing tags and that both imprints name the operator and carry no dispute resolution.
- `thirdparty_test.go` proves the site makes no third party request. It reads every element
  the browser fetches on its own and every CSS `@import` and `url()`, and fails on an absolute
  `http(s)://` reference. A plain `<a href>` is excluded: following it is the visitor's choice.
- `site_test.go` and `analytics_test.go` run the real handler over the embedded build.
