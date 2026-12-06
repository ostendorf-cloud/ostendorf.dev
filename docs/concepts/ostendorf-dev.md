# ostendorf.dev content

## Problem

- The repository is a govue scaffold: embedded SPA, metrics listener, chart, CI. No content.
- `old_ostendorf.dev` is a static link page: GitHub, LinkedIn, email, nothing else.
- Projects, skills and tools exist as hand written data in the `cv` repository and as
  repositories on GitHub. A visitor to this site sees none of it.
- The `cv` repository serves that data through its service `cvd`. This site has no code
  that reads it.
- There is no contact channel on this domain. A visitor has to already know an email address.
- There is no page for setup, tools or homelab.

## Goals

- A visitor sees Simon's projects, each with a hand written description and, where GitHub
  has them, its languages and latest release, all read from `cvd`.
- A visitor sees skills and tools, read from `cvd` at runtime.
- A visitor sees a uses page: setup, tools, homelab.
- A visitor can send a message through a contact form, delivered over SMTP.
- A `cvd` outage after one successful read changes no page and fails no probe.
- The site starts and runs without any `cvd`. Missing cv data shows a placeholder and
  breaks nothing.
- No request the site serves causes the visitor's browser to contact any third party, or
  to receive any cookie set by anyone but this site. This includes `cvd`.
- Project and skill pages stay crawlable without running JavaScript.

## Non goals

- Editing CV or project description text in this repository. That stays in `cv`.
- A CMS or an admin UI for content. Content is data read in, not authored here.
- The changes to the `cv` repository and to `cvd`. They were prerequisites, built there.
- A page that renders the data (issues 5 and 6) and the PDF download. The API serves JSON only.
- A background timer, a disk copy of the document, a GitHub call from this site or a token.
- Matching simon-ostendorf.de's or ostendorf.tech's own design system or copy.
- Session based features beyond the contact form (no login, no profile).

## Approach

- The site is two images: a frontend that serves the prerendered Vue application and an API.
  The Ingress sends `/api` to the API and everything else to the frontend, so the browser sees
  one origin. [ADR 0002](../adr/0002-split-the-site-into-two-images.md) records the split.
- The API reads the cv document from `cvd` at runtime, server to server, into a cache
  with the last good copy as fallback. [ADR 0001](../adr/0001-read-cv-data-from-cvd-at-runtime.md)
  records the decision and the cache, retry and placeholder policy.
- Two prerequisites in the `cv` repository came first: GitHub enrichment in `cvd`, and a public
  Go client package, `github.com/ostendorf-cloud/cv/client`, that the API imports. The client
  ignores unknown keys, refuses only an unknown `schema_version`, and sends `If-None-Match` on
  a refresh after expiry. The dependency is a pseudo version until `cv` tags a release.
- The API serves the data as JSON under `GET /api/cv/{lang}` for `de` and `en`: projects,
  skills, skill categories, tools and certificates, the site view of the document. Contact
  data, experience and references stay in `cvd`, and so does every pointer to an experience:
  a skill's evidence is served for projects and certificates only. The API answers `503` with
  `Retry-After: 30` and the error code `unavailable` while it holds no copy, and `503` with
  `not_configured` when no `cvd` is set. The code lives in `cmd/api` and
  `cmd/api/internal/content`.
- The Vue pages that show the data fetch it from the API in the browser and show a placeholder
  while the API answers `503`. Static pages (home, uses, legal, 404) stay prerendered through
  `internal/routes` and `task prerender`. The views are for issue 5.
- The contact form is built on govue and holds no contact code of its own. govue's `contact`,
  `pow`, `mail`, `ratelimit` and `middleware` packages and its Vue `GovueContactForm` do the
  work. This site wires them and supplies configuration and copy.
  - The API mounts `GET /api/v1/contact/challenge` and `POST /api/v1/contact` in
    `cmd/api/contact.go`. `internal/apiconfig` reads the recipient, the sender, the SMTP
    server, the challenge keys and the four limits. The secrets come through `_FILE` twins.
  - The routes are stateless: no session, no cookie and no CSRF token. The protection is an
    origin check, strict JSON, a honeypot field, per client limits, a signed single use proof
    of work bound to the host of `SITE_URL`, a global mail ceiling and a send timeout.
  - `web/src/views/ContactView.vue` renders `GovueContactForm` with a client that omits
    credentials. The proof of work runs in govue's Web Worker from the own origin. The form
    needs the consent box and links the privacy page. The consent, form and privacy texts are
    drafts until the owner reviews them.
  - The solved challenges and the limiter counters live in the API process. The chart runs
    exactly one replica with the `Recreate` strategy and refuses more. A restart drops them,
    which only lets an old challenge be solved again within its short validity.
  - The mail leaves through the operator's own SMTP server and nothing is stored on this
    site. Without a key or an SMTP host the routes answer `503` `not_configured` and the
    site still starts.
  - Tests use a fake mail sender. No real SMTP exchange is part of the test suite.
- Boundary against the sibling sites:
  - simon-ostendorf.de is the neutral hub and renders the CV page. It stays the single
    place for the short, identity-level summary and the outbound links to the other two.
  - ostendorf.tech is Simon Ostendorf Veranstaltungstechnik, a separate business brand.
    Nothing about event technology belongs here.
  - ostendorf.dev carries the deep, developer facing content only: the full project
    list, skills and tools, the uses page and this contact form. It does not restate the
    CV page's own summary.

## Configuration and behaviour

Decided by the owner on 2026-11-27. The names follow `internal/apiconfig/config.go` and
`.env.example`: upper case, the service prefix first, durations as Go duration strings.

| Setting | Default | Notes |
| --- | --- | --- |
| `CVD_URL` | none, optional | Base URL of `cvd`, no path, no credentials. Empty means no `cvd`. |
| `CVD_CACHE_TTL` | `5m` | Age after which a request triggers a refresh, 1s to 24h. |
| `CVD_TIMEOUT` | `5s` | Bound of one call to `cvd`, 1s to 30s as `UMAMI_TIMEOUT`. |

- Only the API reads these. The frontend gets none of them and holds no secret.
- `cvd` is optional, decided by the owner on 2026-11-29. The site starts and runs without it.
  The service lives at `cv.ostendorf.systems` and is reachable only inside the owner's local
  network. That name is one possible value of `CVD_URL`, never a default.
- The chart exposes the three values under `config.cvd` (`url`, `cacheTtl`, `timeout`). The
  URL has no default, so the chart names no host. All three render only when the URL is set.
  `charts/ostendorf.dev/README.md` documents the values.
- Without `CVD_URL` the API starts, logs that no `cvd` is configured, stays healthy and ready,
  and makes no call. `GET /api/cv/{lang}` answers `503` with the error code `not_configured`
  and no `Retry-After`, since a retry cannot help until an operator sets a `cvd`. A `cvd` that
  is set but gives no copy answers `503` with `unavailable` and `Retry-After: 30`.
  Once started, a `cvd` that is down never fails a probe.
- While `config.cvd.url` is set, the API's NetworkPolicy allows egress to DNS and to `cvd`.
  `api.networkPolicy.cvd.to` names the destination, see the chart README. Without the URL the
  policy has the DNS rule only, since the API calls nothing.
- The placeholder is the API's `503` answer, whatever its code. The Vue pages turn it, and a
  network failure, into a short neutral notice in the site's shell. Home, uses, legal pages
  and the probes are unaffected.
- The API requests `de` and `en` and keeps one copy per language.
- The log carries one line per failed read, per refused schema version and per recovery.
- The privacy page has one paragraph on the server to server call to `cvd`, in German and
  English. It says the call happens only when the operator configured a `cvd`.
  `docs/analytics.md` records what the call carries and what the API keeps.

## Alternatives considered

- The alternatives for reading the data are in ADR 0001: build time merge, a background
  poller, a failed readiness probe, the browser calling `cvd`, and a client of this site's own.
- Prerendering only the static pages and rendering projects and skills client side from an
  embedded JSON. Dropped: it leaves the main reason to visit the site uncrawlable.

## Open questions

- The data pages fill in the browser from the API, so a crawler that runs no JavaScript sees
  the shell only. Is that acceptable, or do they need prerendering from the API? Owner: issue 5.
- How does `cvd` reload its data without a restart? It reads once at start today. Owner: the
  `cv` repository's sync work, see `cv`'s concept doc.
- Which SMTP port does the mail server of the cluster accept for submission, and does it
  need a login? The chart has no default host and defaults the port to 587, which is
  unconfirmed. Owner: the operator of the mail server.
- The mail subject and body are govue's defaults. Does the owner want its own wording?
  Owner: the review of the contact texts.
- Should ostendorf.dev link to simon-ostendorf.de and ostendorf.tech in its own nav or
  footer, and is there a shared convention for that across all three sites? Owner: not
  yet assigned.
