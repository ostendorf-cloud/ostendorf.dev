# ostendorf.dev

The developer site of Simon Ostendorf: projects, skills and contact.

The global baseline already applies here and is not repeated below. This succeeds
old_ostendorf.dev, a plain HTML and CSS link page with no JavaScript and no third party
request. This site keeps that no-third-party-request property while becoming a govue
application.

## Layout

The site ships as two images from one `Dockerfile`: `frontend` and `api`. See
`docs/adr/0002-split-the-site-into-two-images.md`.

- `cmd/frontend` and `internal/frontendconfig`: govue's frontend serving the prerendered site.
  It embeds `dist/`. Details in `cmd/frontend/AGENTS.md`.
- `cmd/api` and `internal/apiconfig`: the API, no embedded frontend. It serves
  `GET /api/cv/{lang}`, read from `cvd` by the store in `cmd/api/internal/content`, and the two
  contact form routes under `/api/v1/contact`, built on govue. Details in `cmd/api/AGENTS.md`.
- `internal/routes`: the one route table, `routes.json`. Details in `internal/routes/AGENTS.md`.
- `internal/embedfs`: fails a missing `dist` at startup.
- `internal/depsync`: ties `go.mod`, `web/package.json`, `renovate.json`, the `Dockerfile` and
  `mise.toml` together. See "govue's two halves move together" below.
- `web/`: the Vue application, a pnpm git dependency on govue's Vue package. Details in
  `web/AGENTS.md`.
- `charts/ostendorf.dev/`: the Helm chart of both images. Details in `charts/AGENTS.md`.
- `Dockerfile` and `docker-compose.yaml`: build and run both images locally. Compose publishes
  only the frontend, which forwards `/api` to the API.
- `scripts/smoke-test-image.sh <image> frontend|api`: starts a built image and asserts health,
  readiness, metrics and one public request. The `docker-build` job runs it per image and
  platform.
- `docs/`: `concepts/ostendorf-dev.md` is the design, `analytics.md` states what is counted and
  logged and is the source of the privacy text, `adr/` holds the decisions.

## A build needs the frontend first

`cmd/frontend` cannot compile against an empty `dist/`: `go:embed` fails when its pattern
matches no file. `cmd/frontend/dist/` is gitignored and written by `task web:build` and
`task prerender`. Both run once per Task invocation, whoever depends on them.

- `task build:frontend`, `task build` and `task test:go` declare that dependency.
- `task build:api` declares none: `cmd/api` embeds nothing.
- A bare `go build ./...` or `go test ./...` fails on a fresh checkout. Run the Task target, or
  `task web:build && task prerender` once first.

## Operator facts come from the deployment

The imprint and the privacy page name the operator. No operator fact sits in source, tests,
docs or the chart, and `CONTACT_TO` has no default either.

- The frontend reads `OPERATOR_NAME`, `OPERATOR_STREET`, `OPERATOR_POSTAL_CODE`,
  `OPERATOR_CITY` and `OPERATOR_EMAIL` (required) and seven optional `OPERATOR_*` values
  through govue's `operator` package. It refuses to start when a required one is missing or a
  placeholder. The API refuses to start without `CONTACT_TO`.
- The chart takes them as `operator.*` and `config.contactTo`. The render fails naming each
  empty or blank key. Details in `charts/AGENTS.md`.
- Tests, scripts and examples name the operator `Example Operator` and use addresses on
  `example.org`, such as `contact@example.org`. Never write a real fact
  or address into the tree. `git grep` for the owner's name and domain mail before a commit.
- Facts that must show without JavaScript are not covered yet. A follow-up issue tracks them.

## govue's two halves move together

govue releases a Go module and a Vue package under one tag. `go.mod` and
`web/package.json` must always name the same tag. A mismatch takes half of a release silently.

- `task check:govue-version` (`internal/depsync`) compares the version `go list -m` resolves
  with the tag in package.json's `ostendorf-cloud/govue#<tag>&path:/web` specifier.
- It also fails when `web/pnpm-lock.yaml` resolves the dependency without `path: /web`. pnpm
  10 can write that resolution, and the install then takes the whole govue repository
  (pnpm/pnpm#12304, fixed by pnpm/pnpm#12344, not backported to pnpm 10).
- Renovate raises both halves as one `govue` group. A regex custom manager reads the tag,
  because Renovate's npm manager skips the `&path:/web` specifier.
- The shared preset `govue-lockfile` regenerates `web/pnpm-lock.yaml`.
- The group's `constraints.pnpm` equals the pin in `mise.toml`. Move both together.
- The `Dockerfile`'s `ARG PNPM_VERSION`, its corepack line and its `# renovate:` comment are
  tied to `mise.toml` the same way. `internal/depsync` fails when any of it goes missing.

## Images and chart

- Base images are pinned by manifest list digest. A bump keeps the tag comment and the digest
  together.
- CI builds each image natively per platform, pushes by digest and merges a manifest list.
  `docker buildx imagetools inspect` must list `linux/amd64` and `linux/arm64`.
- `FRONTEND_DEV_API_PROXY` is for `docker-compose.yaml` only. The chart never sets it, and a
  chart test holds that.
- A chart change needs a helm-unittest case. A render-time `fail` needs a `failedTemplate`
  case, because `helm lint` cannot see it.

## Verify before committing

```sh
task check
```

`task --list` shows the individual targets, including the small ones `task check` aggregates.
`task check` cannot run `validate:kubeconform` offline, because it downloads schemas.

## Scope of this milestone

The page shell, the one route table, prerendering and the two images are implemented. The
site's content is not. Each item below adds a view, a route table entry and a nav item:

- Projects, skills and certificates, read at runtime from `cvd`, the `cv` repository's
  service. The API serves the data as JSON and answers 503 while it has no copy, see ADR 0001.
  `cvd` is optional: without `CVD_URL` the API starts and answers 503 `not_configured`. The
  views must show a neutral placeholder on any 503 or network failure. The projects and skills
  views exist, see `web/AGENTS.md`.
- The contact form exists: govue's `GovueContactForm` in the browser, govue's `contact`
  handlers in the API, SMTP delivery, no third party, no session and no cookie. The API
  therefore runs one replica. The consent, form and privacy texts are drafts for the owner.
  See `cmd/api/AGENTS.md`, `web/AGENTS.md` and the chart README.
- A uses page: setup, tools, homelab.

## Deviations

- `LICENSE` is proprietary, all rights reserved, not the baseline's Apache-2.0: this is one
  person's own site, and reusing it would misidentify the source of a service. No per-file
  licence header and no reusable license-header workflow for the same reason. `NOTICE`
  records what `LICENSE` does not cover.
- The Helm chart lives at `charts/ostendorf.dev/`, matching the repository's own name, but its
  `Chart.yaml` `name` and every rendered object name use `ostendorf-dev`: a literal dot is
  invalid in a `Service`'s `metadata.name` (RFC 1035 label).
- `helm-unittest` is pinned in `mise.toml` through mise's generic `github:` backend with a
  `postinstall` hook, not a registry entry: it is not in the mise registry, and
  `helm plugin install <url>` is forbidden by the baseline.
- The chart's NetworkPolicy is on by default per workload, rendered through the
  `ostendorf-netpol` library chart. The frontend has no egress except DNS and Umami while
  `config.umami.url` is set, and the API none except DNS and cvd while `config.cvd.url` is
  set. ADR 0003 records this and supersedes the NetworkPolicy part of ADR 0002.
