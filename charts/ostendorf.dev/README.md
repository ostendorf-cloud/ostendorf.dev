# ostendorf-dev

Installs [ostendorf.dev](https://github.com/ostendorf-cloud/ostendorf.dev) on a Kubernetes
cluster. The site is two workloads released under one tag and deployed together:

- The frontend serves the prerendered pages and the single page application.
- The API serves everything under `/api`. It reads the cv data from `cvd` at runtime.

Each workload has its own `Deployment`, `Service`, `ServiceAccount` and optional
`NetworkPolicy`. One `Ingress` or `HTTPRoute` routes `/api` to the API and every other path to
the frontend, so both share one origin and the browser needs no CORS.

## Prerequisites

- Kubernetes 1.27 or newer.
- Only if `httpRoute.enabled` is set: the Gateway API CRDs and a running `Gateway` with a
  listener that allows this release's namespace. See "External routing" below; this chart
  ships neither.
- Only if a `NetworkPolicy` is enabled: a CNI that enforces `NetworkPolicy`. On any other
  cluster the objects render and do nothing, with no error or warning.

## Installing

```sh
helm install ostendorf-dev charts/ostendorf.dev
```

`config.cvd.url` is optional. Without it the site installs and runs, and the API's cv route
answers `503`. To read the cv data from a `cvd`, add `--set config.cvd.url=<base URL of cvd>`.
See "The cvd address" below.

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

`/healthz`, `/readyz` and `/metrics` are served on a second, administrative listener of each
workload (`<workload>.service.adminPort`, default `8081`), never on the public
`<workload>.service.port`. The probes in `templates/deployment-frontend.yaml` and
`templates/deployment-api.yaml` point at the `admin` container port. `templates/ingress.yaml`
and `templates/httproute.yaml` only ever route to the public ports. A `ServiceMonitor` or
`PodMonitor` (not part of this chart) can scrape the admin port directly, in-cluster.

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
- An admin port is never routed.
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

## NetworkPolicy

Each workload has its own `NetworkPolicy`, `frontend.networkPolicy` and `api.networkPolicy`.
Both default to `enabled: false`, because the policy cannot render without the namespace of
your ingress controller or `Gateway`, and no default fits every cluster. Enabled, a policy
denies all other ingress and egress for its pods.

- Ingress to the public port comes from `<workload>.networkPolicy.ingressController` only.
  `namespaceSelector` is required and the render fails without it.
- Ingress to the admin port comes from `<workload>.networkPolicy.metrics`, when either of its
  selectors is set. With both empty only the node's own kubelet probes reach it.
- The frontend has no egress unless `config.umami.url` is set, so its policy denies all egress
  by default. While the URL is set, page views are counted on the server and the frontend gets
  two egress rules: DNS, and Umami. `frontend.networkPolicy.umami` names the Umami destination
  with a `cidr`, a `namespaceSelector` or a `podSelector`, and the render fails when all three
  are empty. `port` is the port the Umami URL names, `443` by default.
- Egress for DNS goes to kube-dns in `kube-system` on port 53 over UDP and TCP.
  `<workload>.networkPolicy.dns` replaces that destination. Null both selectors for a rule on
  port 53 to any destination.
- While `config.cvd.url` is set, the API gets two egress rules: DNS, and `cvd`.
  `api.networkPolicy.cvd` names the `cvd` destination with a `cidr`, a `namespaceSelector` or a
  `podSelector`, and the render fails when all three are empty. `port` is the port
  `config.cvd.url` names, `443` by default. The chart cannot derive the destination from the
  URL, because a `cvd` outside the cluster is an address and one inside it is a selector.
- Without `config.cvd.url` the API calls nothing. Its policy then carries no egress rule at
  all, DNS included, and denies all egress. `api.networkPolicy.cvd` is not needed.

## Values

See `values.yaml` for the full, commented list. The `frontend` and `api` blocks have the same
shape. The ones most deployments touch:

| Key | Description | Default |
| --- | --- | --- |
| `frontend.image.repository` | Frontend image | `ghcr.io/ostendorf-cloud/ostendorf-dev-frontend` |
| `api.image.repository` | API image | `ghcr.io/ostendorf-cloud/ostendorf-dev-api` |
| `<workload>.image.tag` | Image tag | `.Chart.AppVersion` |
| `<workload>.replicaCount` | Pod replicas. The page rate limit is per pod, so several frontend replicas weaken it. | `1` |
| `<workload>.service.port` | Public `Service` and container port, the only one `Ingress`/`HTTPRoute` ever route to | `8080` |
| `<workload>.service.adminPort` | govue's admin listener: health, readiness and metrics, in-cluster only | `8081` |
| `<workload>.resources` | Pod resource requests and limits | see `values.yaml` |
| `<workload>.networkPolicy.enabled` | Create the `NetworkPolicy`; see "NetworkPolicy" above | `false` |
| `<workload>.networkPolicy.ingressController` | Namespace and pods of the ingress controller or `Gateway`. `namespaceSelector` is required when enabled. | `{}` |
| `frontend.networkPolicy.umami` | Egress destination for Umami, required when enabled and `config.umami.url` is set | `{}` and port `443` |
| `api.networkPolicy.cvd` | Egress destination for `cvd`, required when enabled and `config.cvd.url` is set | `{}` and port `443` |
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
| `config.trustedProxyCidrs` | `TRUSTED_PROXIES` of both workloads: CIDRs of the `Ingress` controller or `Gateway` in front. Without it every request comes from the proxy and nothing is counted. | `""` |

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
- It is not a secret. `cvd` takes no token and the API holds no secret.
- `values.schema.json` and the application both accept `http://` or `https://` without
  credentials, query or fragment. Use `https` for a `cvd` outside the cluster.
- The API reads `cvd` on a request, never at start. A down `cvd` neither stops the API nor
  fails its readiness probe. A configured `cvd` that gave no copy yet makes the route answer
  `503` with the error code `unavailable` and `Retry-After: 30`. See
  `docs/adr/0001-read-cv-data-from-cvd-at-runtime.md`.
- With `api.networkPolicy.enabled` and `config.cvd.url` set, also set
  `api.networkPolicy.cvd`: see "NetworkPolicy".
- `task lint:helm` and `task validate:kubeconform` render both without and with a
  placeholder address.

## Upgrading

The values layout changed from one flat workload to a `frontend` and an `api` block, and the
single image `ghcr.io/ostendorf-cloud/ostendorf.dev` is gone. A values file written for the
single workload must move `image`, `replicaCount`, `service`, `resources` and the probes under
`frontend` and `api`. `ingress.hosts[].paths` is gone, since the paths are fixed. No release of
the old layout has shipped, so no installed release breaks.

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
`task test:helm` runs `helm-unittest` separately. Each has its own job in CI. A
live end-to-end install into a real cluster is a separate, tracked follow-up, not part of this
chart's static verification.
