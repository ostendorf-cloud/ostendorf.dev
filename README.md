# ostendorf.dev

The developer site of Simon Ostendorf: projects, skills and contact.

## What it does

Two Go services, released and deployed together:

- The frontend serves a Vue 3 single page application built on the organisation's own `govue`
  framework, prerendered per page under `/en/` and `/de/`.
- The API serves everything under `/api`. Its one endpoint, `GET /api/cv/{lang}`, serves the cv
  data read from an optional `cvd` service.

This milestone ships one placeholder page carrying the real contact and profile links from the
predecessor link page; projects, skills and a contact form are later milestones, see
`AGENTS.md`.

## Install

```sh
task setup
```

Installs the pinned toolchain (Go, Node, pnpm, and the lint and release tooling) through `mise`.

## Use

```sh
task build        # builds the SPA, then compiles bin/frontend and bin/api
bin/frontend
bin/api
```

Each binary needs its required variables, see "Configuration" below, and refuses to start
without them. Each listens on `:8080` and answers `/healthz`, `/readyz` and `/metrics` on a second,
administrative listener at `:8081`, never on the public one. Both addresses are configurable
through `ADDR` and `ADMIN_ADDR`, so run the two on different ports on one machine. See
"Configuration" below.

## Configuration

`.env.example` lists every variable. Six have no default and are required. None is a secret.

- `OPERATOR_NAME`, `OPERATOR_STREET`, `OPERATOR_POSTAL_CODE`, `OPERATOR_CITY` and
  `OPERATOR_EMAIL` name the operator in the imprint and the privacy page. The frontend reads
  them through govue's `operator` package and refuses to start when one is missing or a
  placeholder. `OPERATOR_COUNTRY`, `OPERATOR_PHONE`, `OPERATOR_REPRESENTATIVE`,
  `OPERATOR_REGISTER`, `OPERATOR_VAT_ID`, `OPERATOR_CONTENT_RESPONSIBLE` and
  `OPERATOR_DATA_PROTECTION` are optional, and an unset one leaves its line out.
- `CONTACT_TO` is the recipient of every contact mail. The API refuses to start without it.
- `UMAMI_URL` and `UMAMI_WEBSITE_ID` turn on server side page view counting. Both or neither.
- `TRUSTED_PROXIES` names the proxies in front of the service, so the client address is known.
- `CVD_URL` is the base URL of a `cvd`, the cv service. It has no default. Without it the API
  starts, calls nothing and answers `GET /api/cv/{lang}` with `503` and the error code
  `not_configured`. The site runs without cv data. `CVD_CACHE_TTL` and `CVD_TIMEOUT` tune a
  configured `cvd`.

What is counted, and what is not, is in `docs/analytics.md`.

## Container

```sh
cp .env.example .env
docker compose up --build
```

`.env.example` sets the required variables to invented values on a reserved domain. Replace
them with your own. Compose refuses to start while one is empty, and names it.

Builds the multi-stage `Dockerfile` once and starts two images from it, a `frontend` and an
`api` target, each a static Go binary on a minimal non-root runtime stage with no shell. The
frontend is at `http://localhost:8080`. The API is not published to the host: the frontend
forwards `/api` to it through `FRONTEND_DEV_API_PROXY`, which is for `docker-compose.yaml` only
and never part of the chart. In a cluster the Ingress routes `/api` instead. See
`charts/ostendorf.dev/README.md` for a cluster installation.

The published images are `ghcr.io/ostendorf-cloud/ostendorf-dev-frontend` and
`ghcr.io/ostendorf-cloud/ostendorf-dev-api`. Each is one manifest list covering `linux/amd64`
and `linux/arm64`.

`scripts/smoke-test-image.sh <image-ref> frontend|api` starts an already built image the same
way and asserts its admin listener (`:8081`) answers `/healthz`, `/readyz` and `/metrics`, its
public listener answers what that image should, and the public listener itself does not answer
`/metrics`. The `docker-build` job in `.github/workflows/checks.yaml` runs it against each image
it just built, so every container has started and served a real request at least once before
anyone ever runs it in the cluster.

## Development

```sh
task setup
task check
```

`task check` runs every lint, build and test target one after another; `task --list` shows them
individually. `task web:build` and `task prerender` have to run before `cmd/frontend` can
compile, since it embeds their output; `task build` and `task test:go` already declare that
dependency, so running either one through Task is enough.

Releases are driven by [release-me](https://github.com/ostendorf-cloud/release-me): Conventional
Commits decide the version, and merging the release pull request it maintains cuts the release.
`CHANGELOG.md` is generated, never hand edited.

## License

Proprietary, all rights reserved. See `LICENSE` and `NOTICE`.
