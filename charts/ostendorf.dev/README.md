# ostendorf-dev

Installs [ostendorf.dev](https://github.com/ostendorf-cloud/ostendorf.dev) on a Kubernetes
cluster. The site is two workloads released under one tag and deployed together:

- The frontend serves the prerendered pages and the single page application.
- The API serves everything under `/api`. It reads the cv data from `cvd` at runtime and
  serves the two routes of the contact form.

Each workload has its own `Deployment`, `Service`, `ServiceAccount` and `NetworkPolicy`.
One `Ingress` or `HTTPRoute` routes `/api` to the API and every other path to the frontend,
so both share one origin and the browser needs no CORS.

## Prerequisites

- Kubernetes 1.27 or newer.
- Only if `httpRoute.enabled` is set: the Gateway API CRDs and a running `Gateway` with a
  listener that allows this release's namespace. See "External routing" below; this chart
  ships neither.
- A CNI that enforces `NetworkPolicy`, because both policies are on by default. On any other
  cluster the objects render and do nothing, with no error or warning.
- Access to `oci://ghcr.io/ostendorf-cloud/charts`, for the `ostendorf-netpol` library chart
  this chart depends on. `helm dependency build` fetches it into `charts/`.

## Installing

```sh
helm dependency build charts/ostendorf.dev
helm install ostendorf-dev charts/ostendorf.dev --values my-values.yaml
```

The first command fetches the `ostendorf-netpol` library chart. The published chart below
already contains it.

The chart installs only with values of your own. `my-values.yaml` must set the five required
`operator.*` values and `config.contactTo`, and the chart ships no default for any of them. See
"The operator and the contact recipient" below.

`config.cvd.url` is optional. Without it the site installs and runs, and the API's cv route
answers `503`. To read the cv data from a `cvd`, add `--set config.cvd.url=<base URL of cvd>`.
See "The cvd address" below.

The contact form needs a mail server and a Secret. Without them the site installs and runs,
and both contact routes answer `503` `not_configured`. See "The contact form" below.

This chart is also published as an OCI artifact, at
`oci://ghcr.io/ostendorf-cloud/charts/ostendorf-dev`, versioned in lock-step with every release:

```sh
helm install ostendorf-dev oci://ghcr.io/ostendorf-cloud/charts/ostendorf-dev --version <version>
```

or pull it without installing:

```sh
helm pull oci://ghcr.io/ostendorf-cloud/charts/ostendorf-dev --version <version>
```

The two images are `ghcr.io/ostendorf-cloud/ostendorf-dev-frontend` and
`ghcr.io/ostendorf-cloud/ostendorf-dev-api`. Both default to the chart's `appVersion` as tag.

## Health, readiness and metrics

`/healthz`, `/readyz` and `/metrics` are served on a second, metrics listener of each
workload (`<workload>.service.metricsPort`, default `9090`), never on the public
`<workload>.service.port`. The probes in `templates/deployment-frontend.yaml` and
`templates/deployment-api.yaml` point at the `metrics` container port. `templates/ingress.yaml`
and `templates/httproute.yaml` only ever route to the public ports. The main `Service` objects
carry the port `http` only. Each workload has its own `<fullname>-metrics` `Service`: type
`ClusterIP`, the port `metrics` only, and the label `app.kubernetes.io/component: metrics`.
The chart ships an optional `ServiceMonitor` for each workload, see
"Metrics" below. The `NetworkPolicy` of each workload admits the scraper, see
"NetworkPolicy".

## Metrics

`templates/servicemonitor.yaml` renders one `ServiceMonitor` per workload for the Prometheus
Operator. It is copied from the reference of the `ostendorf-netpol` library chart and renders
nothing while `metrics.serviceMonitor.enabled` is `false`, the default. Each object selects the
metrics `Service` of its workload by the selector labels plus the component label `metrics`
and scrapes the port `metrics` on the path `/metrics`. The endpoint is fixed, not a value.

| Value | Description | Default |
| --- | --- | --- |
| `metrics.serviceMonitor.enabled` | Render a `ServiceMonitor` for the frontend and one for the API. Needs the `ServiceMonitor` CRD of the Prometheus Operator while `true`. | `false` |
| `metrics.serviceMonitor.interval` | Scrape interval as a Prometheus duration, for example `30s`. Empty leaves the field out, so the scrape interval of the Prometheus applies. | `""` |
| `metrics.serviceMonitor.labels` | Extra labels on both objects, for example the label the Prometheus selects monitors by. They come on top of the labels of the workload, and a key that both set takes the value of `labels`. | `{}` |

The scraper also has to pass the `NetworkPolicy`, see `<workload>.networkPolicy.scraper.from`.

## External routing

This chart reaches external traffic to its own `Service` objects two ways, chosen by
`ingress.enabled` and `httpRoute.enabled`. Both default to `false`: a default install creates
neither, reachable only from inside the cluster, until one is deliberately turned on. They are
mutually exclusive: turning both on fails the install or upgrade with a readable message
naming which one to turn off, enforced once in `templates/deployment-frontend.yaml`, the one
template that always renders regardless of which routing flag is set.

The routing is fixed, not values-driven:

- The prefix `/api` goes to the API `Service` on `api.service.port`.
- Every other path goes to the frontend `Service` on `frontend.service.port`.
- The metrics port is never routed.
- The longest matching prefix wins, so the order of the two rules does not matter.

### Ingress

Set `ingress.enabled: true`. `ingress.hosts` names the hosts, and `ingress.tls` carries the
certificate configuration directly on the `Ingress` object: this chart owns that configuration.

### Gateway API HTTPRoute

Set `httpRoute.enabled: true`, `httpRoute.parentRefs.name` and `httpRoute.parentRefs.namespace`
to the `Gateway` this release attaches to. The namespace is required, not optional the way
`ingress.className` is: a `Gateway` is almost always platform owned and lives in a different
namespace than this release, and the Gateway API's own default for an unset
`parentRefs.namespace` is the `HTTPRoute`'s own namespace, normally wrong here.

This chart never creates the `Gateway` and never ships the Gateway API CRDs (`Gateway`,
`HTTPRoute` and the rest): both are cluster-level prerequisites, installed and operated once
per cluster by the cluster operator, outside this chart. The `Gateway`'s own `allowedRoutes`
decides whether it actually accepts this `HTTPRoute`; a `httpRoute.enabled: true` release that
the `Gateway` does not allow installs without error but never actually receives traffic.

Unlike `Ingress`, an `HTTPRoute` carries no `tls` field of its own. TLS terminates on the
`Gateway`'s listener instead, which the cluster operator, not this chart, owns and configures;
`httpRoute.hostnames` only has to match a hostname the listener itself already serves for
traffic to reach this `HTTPRoute` at all.

### Trusted proxies

`config.trustedProxyCidrs` becomes `TRUSTED_PROXIES` of both workloads, the proxies whose
`X-Forwarded-For` the site believes. Behind an `Ingress` or a `Gateway` it lists the pods of the
controller or the Gateway, as a comma separated list of addresses or CIDRs, for example
`10.42.1.10/32` or a small range that only those pods use. It does not name the whole pod range
or the whole Service range of the cluster: a client IP header from any other pod would then be
believed. `values.schema.json` refuses a range with the prefix length 0, such as `0.0.0.0/0` or
`::/0`, because it names every address. Where the controller pods get new addresses on a
restart, use the narrowest range that covers them.

Left empty, every request comes from the proxy's own address, and page view counting sees only
the proxy. The chart refuses to render a route without it, and a value of only commas and
whitespace counts as empty. The API's contact limits are keyed on the client address too, so
with the list empty behind an ingress every visitor shares the proxy's one bucket in each
contact limiter.

While a route is on and a workload's policy is on, `<workload>.networkPolicy.ingressController.from`
must name the controller or the Gateway, so the public port of both workloads admits that source
only. The chart refuses to render the combination without a source. The source guard applies per
workload and only while its `networkPolicy.enabled` is true: a workload with
`networkPolicy.enabled: false` needs none. The trusted proxy list is required either way.

## NetworkPolicy

Each workload has its own `NetworkPolicy`, `frontend.networkPolicy` and `api.networkPolicy`.
Both are rendered through the `ostendorf-netpol` library chart and are on by default. A policy
denies all ingress and egress of its pods except what is listed below, and nothing else is
allowed. Both policies govern ingress and egress.

Every `to` and `from` is a raw NetworkPolicy peer list: a `podSelector`, a
`namespaceSelector`, both, or an `ipBlock`. A list replaces its default as a whole. An empty
list opens the port only, to any destination or source. The two exceptions are `dns.to` and
`scraper.from`, where an empty list fails the render. Every target has the same shape and
no `port` value: the port is named by the URL it belongs to.

| Value | Applies to | What it allows | Default |
| --- | --- | --- | --- |
| `<workload>.networkPolicy.enabled` | both | Renders the policy. `false` renders none. | `true` |
| `<workload>.networkPolicy.dns.to` | both | Egress to DNS, port 53 over UDP and TCP, always rendered first. Must not be empty. | CoreDNS in `kube-system`, labelled `k8s-app: kube-dns` |
| `<workload>.networkPolicy.ingressController.from` | both | Ingress to the public port, `<workload>.service.port`. Required while a route is on, see "Trusted proxies". | `[]`, any source |
| `<workload>.networkPolicy.scraper.from` | both | Ingress to the metrics port, `<workload>.service.metricsPort`, and to no other port, from the metrics scraper. Always rendered while the policy is on. Must not be empty: an empty list fails the render. | every pod of the namespace `monitoring` |
| `frontend.networkPolicy.umami.to` | frontend | Egress to Umami, on the port `config.umami.url` names. Rendered only while that URL is set. | `[]`, any destination |
| `api.networkPolicy.cvd.to` | API | Egress to `cvd`, on the port `config.cvd.url` names. Rendered only while that URL is set. | `[]`, any destination |
| `api.networkPolicy.smtp.to` | API | Egress to the mail server, on `config.smtpPort`. Rendered only while `config.smtpHost` is set. | `[]`, any destination |
| `<workload>.networkPolicy.extraIngress` | both | Further ingress rules, appended as they are. | `[]` |
| `<workload>.networkPolicy.extraEgress` | both | Further egress rules, appended as they are. | `[]` |

The targets are what each pod reaches, read from the code:

- The frontend reaches DNS, and Umami while `config.umami.url` is set. The server counts page
  views through govue's analytics package. It never calls the API, because the chart does not
  set `FRONTEND_DEV_API_PROXY`. The browser reaches the API through the `Ingress` or
  `HTTPRoute`.
- The API reaches DNS, `cvd` while `config.cvd.url` is set, and the mail server while
  `config.smtpHost` is set. With neither it calls nothing, so its policy has the DNS rule only.
- The port comes from the URL: the one it spells out, else `80` for `http` and `443` for
  `https`. A `Service` whose `targetPort` differs from its port needs `extraEgress`, since the
  policy sees the pod port.
- The public port admits the ingress controller or `Gateway` only when
  `ingressController.from` names it. While a route is on, the render fails without it, because
  the default admits any source in the cluster. Without a route it stays optional.
- The metrics port serves health, readiness and metrics, and the probes of both pods use it.
  The chart adds no rule for the kubelet, so the CNI must let node traffic through. The
  [Kubernetes documentation](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
  says traffic to and from the node of a pod is always allowed. No conformance suite checks
  it for a default deny policy, but the common CNIs do it in practice.
- A scraper reaches the metrics port through `scraper.from`, rendered by the library's
  `scraperRule`. The default is the namespace `monitoring`, selected by the label
  `kubernetes.io/metadata.name`. That namespace is an unverified default: check it against the
  collector of the cluster and override `scraper.from` where it differs. A list replaces the
  default as a whole. An empty list fails the render instead of opening the metrics port to every
  source. A wide peer such as `namespaceSelector: {}` passes and admits every pod, which is
  the operator's choice.
- A render fails on an empty `dns.to` and on an empty `scraper.from`. Each would otherwise open
  a port to every source or destination.
- Upgrade note: `networkPolicy.metrics.from` is gone, and the values schema rejects it. Move its
  peers to `networkPolicy.scraper.from`. The metrics port rule is no longer opt in: an install
  that set no `metrics` key now admits the metrics port from the namespace `monitoring` only.
- Upgrade note: `<workload>.service.adminPort` is now `<workload>.service.metricsPort`, and the
  default moves from `8081` to `9090`. The port is named `metrics`, not `admin`, and it moved off
  the main `Service` onto a `<fullname>-metrics` `Service`. A `ServiceMonitor` or dashboard
  that selected the main `Service` or the port `admin` must select the metrics `Service` and
  the port `metrics`. The images read `METRICS_ADDR` instead of `ADMIN_ADDR`, with no alias.

## Values

See `values.yaml` for the full, commented list. The `frontend` and `api` blocks have the same
shape. The ones most deployments touch:

| Key | Description | Default |
| --- | --- | --- |
| `frontend.image.repository` | Frontend image | `ghcr.io/ostendorf-cloud/ostendorf-dev-frontend` |
| `api.image.repository` | API image | `ghcr.io/ostendorf-cloud/ostendorf-dev-api` |
| `<workload>.image.tag` | Image tag | `.Chart.AppVersion` |
| `frontend.replicaCount` | Pod replicas. The page rate limit is per pod, so several frontend replicas weaken it. | `1` |
| `api.replicaCount` | Pod replicas. The render fails above `1`, see "The contact form". | `1` |
| `<workload>.service.port` | Public `Service` and container port, the only one `Ingress`/`HTTPRoute` ever route to | `8080` |
| `<workload>.service.metricsPort` | govue's metrics listener: health, readiness and metrics, on its own `ClusterIP` `Service`, in-cluster only | `9090` |
| `<workload>.resources` | Pod resource requests and limits | see `values.yaml` |
| `<workload>.networkPolicy.*` | The NetworkPolicy, on by default. Every key is in the "NetworkPolicy" table above. | see "NetworkPolicy" |
| `metrics.serviceMonitor.*` | The optional `ServiceMonitor`. Every key is in the "Metrics" table above. | see "Metrics" |
| `ingress.enabled` | Create an `Ingress`. Mutually exclusive with `httpRoute.enabled`; see "External routing" above. | `false` |
| `ingress.hosts` | Hosts of the `Ingress`. The paths are fixed. | `[{host: ostendorf.dev}]` |
| `ingress.annotations` | Annotations for the `Ingress` | `{}` |
| `ingress.tls` | TLS configuration for the `Ingress` | `[]` |
| `httpRoute.enabled` | Create a Gateway API `HTTPRoute`. Mutually exclusive with `ingress.enabled`; see "External routing" above. | `false` |
| `httpRoute.hostnames` | Hostnames the `HTTPRoute` matches | `[]` |
| `httpRoute.annotations` | Annotations for the `HTTPRoute` | `{}` |
| `httpRoute.parentRefs.name` | Name of the `Gateway` to attach to. Required when `httpRoute.enabled` is true | `""` |
| `httpRoute.parentRefs.namespace` | Namespace the `Gateway` lives in. Required when `httpRoute.enabled` is true; see "External routing" above for why this has no same-namespace fallback | `""` |
| `httpRoute.parentRefs.sectionName` | Specific listener on the `Gateway` to attach to, when it exposes more than one | `""` |
| `config.umami.url` | `UMAMI_URL` of the frontend: base URL of the Umami instance. Not a secret. Page views are counted only when this and `config.umami.websiteId` are both set; one alone fails the start. See `docs/analytics.md` in the repository. | `""` |
| `config.umami.websiteId` | `UMAMI_WEBSITE_ID` of the frontend: UUID of the website in Umami. Not a secret. | `""` |
| `config.cvd.url` | `CVD_URL` of the API: base URL of `cvd`. Optional, no default. Empty renders no `CVD_URL` and no `cvd` egress rule. Not a secret. | `""` |
| `config.cvd.cacheTtl` | `CVD_CACHE_TTL` of the API: Go duration after which a request triggers a refresh, 1s to 24h. Empty keeps the application default. Rendered only with `config.cvd.url`. | `""` (5m) |
| `config.cvd.timeout` | `CVD_TIMEOUT` of the API: Go duration bounding one call to `cvd`, 1s to 30s. Empty keeps the application default. Rendered only with `config.cvd.url`. | `""` (5s) |
| `config.trustedProxyCidrs` | `TRUSTED_PROXIES` of both workloads: addresses or CIDRs of the `Ingress` controller or `Gateway` pods, not the whole pod range. Required with a route, and a value of only commas and whitespace counts as empty. Without it every request comes from the proxy and nothing is counted. The API's per client limits then share one bucket for the whole site, so the contact form accepts 5 submissions per 10 minutes in total. A range with the prefix length 0 is refused. See "Trusted proxies". | `""` |
| `config.siteUrl` | `SITE_URL` of the API: public origin of the site. Its host is the audience of a proof of work challenge. Always rendered. | `https://ostendorf.dev` |
| `config.contactTo` | `CONTACT_TO` of the API: the recipient of every contact mail. Required, no default. A value that is empty or only whitespace fails the render naming `config.contactTo`. | `""` |
| `operator.name`, `operator.street`, `operator.postalCode`, `operator.city`, `operator.email` | `OPERATOR_NAME`, `OPERATOR_STREET`, `OPERATOR_POSTAL_CODE`, `OPERATOR_CITY` and `OPERATOR_EMAIL` of the frontend: the operator named in the imprint and the privacy page. Required, no default. A value that is empty or only whitespace fails the render naming its key. Quote the postal code, so YAML keeps it a string. | `""` |
| `operator.country`, `operator.phone`, `operator.representative`, `operator.register`, `operator.vatId`, `operator.contentResponsible`, `operator.dataProtection` | `OPERATOR_COUNTRY`, `OPERATOR_PHONE`, `OPERATOR_REPRESENTATIVE`, `OPERATOR_REGISTER`, `OPERATOR_VAT_ID`, `OPERATOR_CONTENT_RESPONSIBLE` and `OPERATOR_DATA_PROTECTION` of the frontend. Optional. An empty or blank value renders no variable and leaves its line out of the pages. | `""` |
| `config.contactFrom` | `CONTACT_FROM` of the API: the sender of every contact mail. | `ostendorf.dev <no-reply@ostendorf.cloud>` |
| `config.smtpHost` | `SMTP_HOST` of the API: the mail server. Empty renders no SMTP variable and no SMTP egress rule. | `""` |
| `config.smtpPort` | `SMTP_PORT` of the API and the port of its egress rule. `587` is STARTTLS, `465` is implicit TLS. Rendered only with `config.smtpHost`. | `587` |
| `config.rateLimit`, `config.challengeRateLimit`, `config.contactRateLimit`, `config.mailRateLimit` | `burst` and `per` of the four contact limits: `RATE_LIMIT_*`, `CHALLENGE_RATE_LIMIT_*`, `CONTACT_RATE_LIMIT_*` and `MAIL_RATE_LIMIT_*`. A key left out keeps the application default. | `{}` |
| `existingSecret.name` | Name of the Secret the operator created. Required once any key below is set. The chart never creates it. | `""` |
| `existingSecret.challengeKeyKey` | Key holding `CHALLENGE_KEY`, hex, at least 32 bytes. Mounted as a file. | `""` |
| `existingSecret.challengeKeyPreviousKey` | Key holding `CHALLENGE_KEY_PREVIOUS`, the key a rotation replaces. Needs `challengeKeyKey`. | `""` |
| `existingSecret.smtpUsernameKey`, `existingSecret.smtpPasswordKey` | Keys holding `SMTP_USERNAME` and `SMTP_PASSWORD`. Set both or neither. | `""` |

### The operator and the contact recipient

The imprint and the privacy page name the operator, and the contact form mails the operator.
These are facts of the deployment, so neither the images nor the chart hold one.

```yaml
operator:
  name: Example Operator
  street: Example Street 1
  postalCode: "12345"
  city: Example City
  email: contact@example.org
config:
  contactTo: inbox@example.org
```

- The frontend reads the `operator.*` values as `OPERATOR_*` variables through govue's
  `operator` package and writes them into every page at start. The prerendered files hold a
  placeholder, never a fact. The API does not read them.
- The render fails while a required value is empty or only whitespace. The message names every
  missing key, for example `operator.name, operator.email must be set`.
- The same holds for `config.contactTo`. The message names `config.contactTo`.
- The schema marks the five operator values and `config.contactTo` as required. It sets no
  `minLength`, because the default is the empty string and a minimum would reject the chart's
  own defaults. The template guard catches the empty and the blank value instead.
- A value above 300 characters or with a control character fails schema validation. The
  frontend also refuses to start on a placeholder such as `[Name]` or `TODO`, a value with
  spaces around it, or an email that is not an address. The pod then fails to start and logs
  the variable at fault, never its value.
- `helm lint` cannot see the guard, since it logs a `fail` and exits zero. Lint and render with
  a values file: `charts/ostendorf.dev/tests/fixtures/operator.yaml` holds made up values on the
  reserved domain `example.org` for this. Use a file, not `--set`, because `--set` turns a
  postal code such as `12345` into a number.
- None of these values is a secret. The site publishes them.

### Page view counting notes

- Only the frontend counts page views. The API receives no Umami variable.
- The chart does not expose `UMAMI_TIMEOUT` and `UMAMI_QUEUE_SIZE` (defaults 5s and 256). They
  are listed in the repository's `.env.example` only.
- `values.schema.json` accepts `http://` or `https://` for `config.umami.url` and does not
  restrict the host. The application is stricter and refuses to start with plain `http` unless
  the host is `localhost`, a loopback address or a name inside the cluster. Use `https` otherwise.
- The chart never sets `FRONTEND_DEV_API_PROXY`. That variable points the frontend at a
  development API for a developer's machine and must never exist in a cluster.

### The cvd address

- `config.cvd.url` is the base URL of `cvd`, the service of the `cv` repository. Only the API
  reads it. The frontend gets no `cvd` variable.
- It is optional, and the chart names no host. The address of `cvd` is the operator's
  decision, and a `cvd` may be reachable only inside the operator's own network.
- While it is empty, the chart renders no `CVD_URL`, no `CVD_CACHE_TTL`, no `CVD_TIMEOUT` and
  no `cvd` egress rule. The API still starts and stays ready. Its cv route answers `503` with
  the error code `not_configured` and no `Retry-After`, and the site shows no cv data.
- It is not a secret. `cvd` takes no token.
- `values.schema.json` and the application both accept `http://` or `https://` without
  credentials, query or fragment. Use `https` for a `cvd` outside the cluster.
- The API reads `cvd` on a request, never at start. A down `cvd` neither stops the API nor
  fails its readiness probe. A configured `cvd` that gave no copy yet makes the route answer
  `503` with the error code `unavailable` and `Retry-After: 30`. See
  `docs/adr/0001-read-cv-data-from-cvd-at-runtime.md`.
- With `config.cvd.url` set, the API's policy opens the port that URL names. Name where `cvd`
  runs in `api.networkPolicy.cvd.to`, or the port stays open to any destination: see
  "NetworkPolicy".
- `task lint:helm` and `task validate:kubeconform` render both without and with a
  placeholder address.

### The contact form

- The API serves `GET /api/v1/contact/challenge` and `POST /api/v1/contact`. The routes keep no
  session and set no cookie.
- The chart never creates a Secret. The operator creates one and names it in
  `existingSecret.name`, with one key per setting in `existingSecret.*Key`. Each named key is
  mounted read only as a file below `/run/secrets/contact`, and the API reads it through the
  `_FILE` twin of its variable. No secret value reaches an environment variable, a values file
  or a rendered manifest.
- `CHALLENGE_KEY` is hex of at least 32 bytes. A rotation sets the new key as
  `challengeKeyKey` and the old one as `challengeKeyPreviousKey`, so challenges already issued
  still verify. Drop the previous key once they have expired.
- Without a challenge key, or without `config.smtpHost`, the API still starts and stays ready.
  The routes answer `503` `not_configured`.
- Set `config.trustedProxyCidrs` to the range of the `Ingress` controller or `Gateway`. The
  API keys every limit on the client address. Without trusted proxies that address is always
  the proxy's, so every visitor shares one bucket: the contact form accepts 5 submissions per
  10 minutes for the whole site, and one visitor can lock out all others.
- The API holds its rate limits, its mail ceiling and the set of solved challenges in memory.
  The render fails when `api.replicaCount` exceeds `1`, and the Deployment uses the `Recreate`
  strategy, since a rolling update runs two pods at once.
- With `config.smtpHost` set, the API's policy opens `config.smtpPort`. Name where the mail
  server runs in `api.networkPolicy.smtp.to`, or the port stays open to any destination.

## Upgrading

The five required `operator.*` values and `config.contactTo` have no default. An install or an
upgrade without them fails the render. `config.contactTo` used to default to the owner's own
address, and that default is gone.

The values layout changed from one flat workload to a `frontend` and an `api` block, and the
single image `ghcr.io/ostendorf-cloud/ostendorf.dev` is gone. A values file written for the
single workload must move `image`, `replicaCount`, `service`, `resources` and the probes under
`frontend` and `api`. `ingress.hosts[].paths` is gone, since the paths are fixed. No release of
the old layout has shipped, so no installed release breaks.

The NetworkPolicy is on by default and follows the `ostendorf-netpol` contract. The old
`ingressController.namespaceSelector`, `ingressController.podSelector`, `umami.cidr`,
`umami.port`, `cvd.cidr` and `cvd.port` keys are gone, and the schema rejects them. Name a
source or destination as a `from` or `to` list instead. The port comes from the URL.

A release with `ingress.enabled` or `httpRoute.enabled` now needs `config.trustedProxyCidrs` and
`ingressController.from` on both workloads, or the render fails. See "Trusted proxies".

## Uninstalling

```sh
helm uninstall ostendorf-dev
```

Removes both `Deployment` objects, both `Service` and `ServiceAccount` objects, the
`NetworkPolicy` objects and the `Ingress` or `HTTPRoute`, whichever was enabled, all created by
this same chart. Nothing stays behind.

## Verification

This chart is verified with:

- `helm lint`, over the default values and the documented ingress-enabled, httpRoute-enabled
  and NetworkPolicy-enabled combinations. `helm lint` never propagates a template's `fail`
  call; it logs it at INFO and still exits zero, so it covers a values mistake schema
  validation would catch, not this chart's own render-time guards.
- `helm template`, for the same combinations as `helm lint` above. The render-time guards in
  `templates/deployment-frontend.yaml`, `templates/httproute.yaml` and both NetworkPolicy
  templates are asserted by `helm-unittest` below, each to fail with its own message rather
  than merely to render. `helm lint` cannot stand in for this: see the bullet above.
- `kubeconform`, against the rendered manifests of the must-succeed combinations. The default
  schema set carries no Gateway API schemas, so an httpRoute-enabled render's `HTTPRoute` is
  validated with a second `-schema-location` added after the default one, pointing at the
  community [CRDs-catalog](https://github.com/datreeio/CRDs-catalog).
- [`helm-unittest`](https://github.com/helm-unittest/helm-unittest), run with
  `helm unittest charts/ostendorf.dev`; see `mise.toml` for how the plugin is pinned. Its
  `failedTemplate` suites cover every render-time guard.

`task lint:helm` and `task validate:kubeconform` hold the must-succeed `--set` combinations;
`task test:helm` runs `helm-unittest` separately. Each has its own job in CI. Every call also
reads `tests/fixtures/operator.yaml`, since the chart renders only with an operator and a
contact recipient.

`task test:chart-install` builds both images, loads them into a kind cluster and runs
`helm install --wait` with the fixture values, once with the other defaults and once with `cvd`
and Umami configured. It checks
per workload that the pod runs under its policy, that the policy selects it, that it governs
egress and ingress and that DNS is its first egress rule. It runs as the `chart-install` job in
CI and needs a container engine, so `task check` leaves it out. A CNI that does not enforce
policy still accepts the objects, so the job does not probe traffic.
