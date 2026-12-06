# Page view counting

ostendorf.dev counts page views on the server with Umami, through govue's `analytics` package.
Nothing runs in the visitor's browser, and no request goes from the page to a third party. This
keeps the no-third-party-request property the site inherited from old_ostendorf.dev.

## What is counted

The statement below is the source for the privacy text, `web/src/legal/PrivacyTextDe.vue` and
`PrivacyTextEn.vue`. A change here is a change there. It follows govue's privacy checklist
(`docs/concepts/govue.md`, section "Analytics").

- A page view is counted on the server after the page was served. No script runs, no cookie is
  set and nothing is stored on the visitor's device.
- Only a `GET` that answered `200`, or `304` on revalidation, with an HTML page counts. Assets
  (a directory under `/assets/` answers 404, never a listing), `robots.txt`, `sitemap.xml`, the
  404 page, redirects, health and metrics are not pages and are not counted.
- The page is reported as its route pattern, for example `/`, never as the requested address. A
  query string, a token, an id or any other part of the address does not leave the server. A
  request that matched no route pattern counts nothing.
- What is sent to Umami: the route pattern, the referring site as an origin (protocol, domain
  and, where present, port, no path or parameters), the first language tag of the browser, the
  browser's user agent and the visitor's IP address.
- The IP address is shortened before it is sent: to its first three bytes for IPv4 and its first
  six bytes for IPv6. Umami derives the country, region and city from it. The shortening makes
  the city less accurate. The site never sets `FullIP`.
- A visitor who sends Do Not Track (`DNT: 1`) or Global Privacy Control (`Sec-GPC: 1`) is not
  counted at all.
- Prefetch requests, requests a browser marks as not a page navigation, bots, empty user agents
  and clients on private or loopback addresses are not counted.
- A slow or unreachable Umami never delays a response. A view that cannot be queued or sent is
  dropped and counted in `analytics_views_dropped_total`. A failure is logged at warn level: the
  first of a class at once, then at most once a minute with the count since the last line.

## Operator facts

The operator's name, address and email are not in the repository. The frontend reads them from
`OPERATOR_*` variables at start and injects them into every page, see `README.md`. The facts
below are not properties of the code either. The owner stated them on 2026-11-19, and the
privacy text says them as the operator's facts:

- The site and the Umami instance run on the owner's own hardware in Germany. There is no
  hosting provider and no processor for hosting.
- Access logs (application and ingress) are kept 30 days. Umami data is kept 14 months.
- Umami derives country, region and city from the shortened address and browser and operating
  system from the user agent. It forms a pseudonymous identifier from the shortened address, the
  user agent, a secret key and the month. The identifier changes monthly. The full address and
  the full user agent are not stored. The wording is taken from ostendorf.tech, which runs the
  same Umami processing.
- Legal basis for logs and counting: Art. 6(1)(f) GDPR. Interest for the logs: secure
  operation, error analysis, abuse defence. Interest for the counting: understanding how the
  site is used. The text says the interest was weighed against the visitor's rights and the
  data is kept minimal. It names no recipients, no third country and no data protection officer
  (owner decision).
- Objection (Art. 21 GDPR): by e-mail to the address in the imprint, and for the counting
  automatically through Do Not Track and Global Privacy Control.

## Access logs

Two logs exist, and the privacy text states them apart.

- The application log is govue's `middleware.AccessLog`, one line per request to the site's
  slog logger: time, method, route pattern, status, bytes, duration in milliseconds and the
  client address resolved behind `TRUSTED_PROXIES`. It has no user agent, no referrer, no raw
  path and no query. A panic is logged with status 500 and raised again unchanged.
- The ingress log is the cluster's, outside this code. The privacy text states the standard
  fields of the old simon-ostendorf.de privacy template: IP address, date and time, request line
  (path and query, method, protocol version), status, bytes, user agent and referrer. The owner
  must confirm that these are the fields the cluster's ingress writes.

## Configuration

Counting is on in production, where both variables are set. It is off unless both are set, and
setting only one stops the start.

| Variable           | Meaning                                               | Secret |
| ------------------ | ----------------------------------------------------- | ------ |
| `UMAMI_URL`        | Base URL of the Umami instance, see below             | no     |
| `UMAMI_WEBSITE_ID` | UUID of the website in Umami                          | no     |
| `UMAMI_TIMEOUT`    | Bound of one post, 1s to 30s, default 5s              | no     |
| `UMAMI_QUEUE_SIZE` | Views that may wait for a worker, 1 to 10000, 256     | no     |
| `TRUSTED_PROXIES`  | CIDRs of the proxies in front, for the client address | no     |
| `SITE_URL`         | Public origin, its host is reported to Umami          | no     |

`UMAMI_URL` must be `https`. Plain `http` is accepted only for `localhost`, a loopback address
and a name only a cluster resolves (a single label such as `umami`, or a name ending in `.svc` or
`.svc.cluster.local`), because visitor addresses would otherwise travel in clear text. The URL
carries no credentials, query or fragment.

`UMAMI_TIMEOUT` and `UMAMI_QUEUE_SIZE` are read from the environment and listed in
`.env.example`. The Helm chart does not expose them: a deployment that needs them sets the
variables itself.
The start logs once whether counting is on, and warns when it is on with `TRUSTED_PROXIES` empty.
Behind an Ingress or a Gateway, `TRUSTED_PROXIES` must name the proxy range. Without it every
request comes from the proxy, which is a private address, and nothing is counted. In the Helm
chart the values are `config.umami.url`, `config.umami.websiteId` and `config.trustedProxyCidrs`.
The chart passes the Umami values to the frontend only. The API gets `TRUSTED_PROXIES` and its
own `CVD_` values, never a Umami value, and the frontend's NetworkPolicy allows Umami egress
while `config.umami.url` is set.

## The cv data read

The API reads the cv data from `cvd` at runtime (ADR 0001), but only when the operator set
`CVD_URL`. This is not page view counting, and the privacy text states it in one paragraph, in
the section on the operation of the site.

- Without `CVD_URL` the API makes no call at all. The cv route answers `503` with the error
  code `not_configured`, and the site shows no cv data. The privacy text says so.
- The call goes from the API to `cvd`, server to server. The browser contacts no other server.
- The call carries no data about the visitor: not the IP address, the user agent, the referrer
  or a cookie of the visitor's request. The API sends a plain `GET` with the query `lang=de` or
  `lang=en`, the header `Accept: application/json` and, once it holds a copy, the entity tag of
  that copy in `If-None-Match`. The Go HTTP library adds its own default headers, for example
  its `User-Agent`. `cvd` sees the address of the API server as the sender.
- The API reads on a request, not per visitor. One read serves every visitor until the copy
  expires.
- The API sends no token, since `cvd` takes none.
- The API keeps the decoded document of each language, its entity tag and the time of the read
  in process memory. It writes no file, and a restart loses the copy. While a read fails it
  serves the last good copy. The copy holds no data about visitors.

## The contact form

The statement below is the source for the section "Contact form" of the privacy text. The text
is a draft until the owner reviews it. The API serves `GET /api/v1/contact/challenge` and
`POST /api/v1/contact`, see `cmd/api/AGENTS.md`.

- The request carries the name, the email address, the message, the consent, the page language,
  the honeypot field and the solved proof of work. The API validates it and sends it as one
  email to `CONTACT_TO`, through the SMTP server named by `SMTP_HOST` and `SMTP_PORT`. It
  writes no database and no file.
- The mail has the sender `CONTACT_FROM` and the visitor's address as reply address. The
  subject and body are govue's defaults. The connection is encrypted (STARTTLS or implicit
  TLS), the environment cannot select a plain one, see `cmd/api/AGENTS.md`.
- The API counts each send in `mail_messages_total{result}` with the values `ok`, `error` and
  `refused`. The counter is served on the metrics listener, holds three numbers in memory and no
  address, name or text.
- The API sets no cookie and reads none. The page's client omits credentials, and the browser
  keeps nothing for the form.
- The proof of work runs in govue's Web Worker, served from the own origin. The challenge is
  signed, valid for one use and bound to the host of `SITE_URL`. It holds no visitor data.
- In memory only, lost on a restart: the hashes of solved challenges, which stop a second use,
  and the limiter counters. The limiters key on the client address (IPv4 address, IPv6 /64) for
  every contact request, the challenge and the send. One more counter limits the mails of the
  whole site and holds no address.
- The API logs a request with the route pattern, the status and the client address, like any
  request. govue's contact package logs only codes, the stage and error type names, never a
  name, an address or message text. A `Subject` or `Body` of this site must keep to that.
- `GET /api/cv/*` stays outside the limiters. The rate limit text says so.
- The page `/contact` is counted as a page view under its route pattern, like any other page.

## Wiring rule

The analytics middleware reads the route pattern the mux sets on the request, so no middleware
that replaces the request may sit between the two. govue's `frontend` package builds the chain,
the access log and the analytics middleware included, and `cmd/frontend` wraps the resulting
server in no middleware of its own. Only the frontend image counts page views: `cmd/api` has no
page and no counting. A page added to `internal/routes/routes.json` is counted under its pattern
with no further work, for example `/en/` and `/de/`.
