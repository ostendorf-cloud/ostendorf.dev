# charts

`charts/ostendorf.dev/` is the Helm chart of both images. The chart `name` and every rendered
object name use `ostendorf-dev`: a literal dot is invalid in a `Service`'s `metadata.name`.

## Shape

- Two workloads under one tag: `frontend` and `api`. Each has its own `Deployment`, `Service`,
  `ServiceAccount` and `NetworkPolicy`, in `templates/<kind>-frontend.yaml` and
  `templates/<kind>-api.yaml`.
- The values nest per workload (`frontend.*`, `api.*`), with `ingress`, `httpRoute` and
  `config` shared at the top level. Both images default to the chart's `appVersion` as tag.
- One `Ingress` or `HTTPRoute` sends `/api` to the API and every other path to the frontend.
  The paths are fixed, not values driven. The metrics port is never routed.
- Ingress and HTTPRoute are mutually exclusive. The `fail` guard sits in
  `deployment-frontend.yaml`, the one template that always renders.
- `config.trustedProxyCidrs` is required while a route is on, and lists the controller or
  Gateway pods, not the whole pod range. A value of only commas and whitespace counts as
  empty: the guard and both env blocks test it through the helper
  `ostendorf-dev.trustedProxies`, so a value the guard refuses never renders.
  `values.schema.json` refuses a prefix length 0 (`not.pattern` `/0+([^0-9]|$)`). Any non digit
  ends the prefix, since the site trims whitespace of every kind around an entry. The cases are
  in `tests/trusted_proxies_schema_test.yaml` and use `10.42.1.10/32` as the single pod
  example. No case accepts a prefix length 0.
- A route with a policy on needs `ingressController.from` on both workloads, or the render
  fails. The source guard applies per workload and only while its `networkPolicy.enabled` is
  true. Both guards sit in `deployment-frontend.yaml` and have their cases in
  `tests/route_guards_test.yaml`.
- The chart never sets `FRONTEND_DEV_API_PROXY`. `tests/no_dev_proxy_test.yaml` holds that.
- The chart never creates a `Secret`. The API reads the contact secrets from one the operator
  made: `existingSecret.name` plus one key name per setting. Each named key is mounted as a file
  and read through the `_FILE` twin, so no value sits in an environment variable. A key without
  a name, a previous key without a current one, and half an SMTP login each fail the render.
- The contact limits live in the memory of the API process. `api.replicaCount` above 1 fails the
  render, and the API Deployment is `Recreate`. Both have a test.
- `config.smtpHost` is empty by default. Empty renders no `SMTP_*` variable and no SMTP egress
  rule, and the contact routes answer 503 `not_configured`.
- `config.cvd.url` is optional and has no default: `cvd` may be reachable only inside the
  operator's network, so the chart names no host. Empty renders no `CVD_URL`, no
  `CVD_CACHE_TTL`, no `CVD_TIMEOUT` and no `cvd` egress rule. The API then starts and its cv
  route answers 503 `not_configured`. `tests/deployment_api_test.yaml` holds both renders.

## Operator and contact recipient

- `operator.*` (five required, seven optional) and `config.contactTo` have no default. The
  frontend takes the operator as `OPERATOR_*` variables, the API takes `CONTACT_TO`.
- A guard in `deployment-frontend.yaml` and one in `deployment-api.yaml` fail the render while a
  required value is empty or only whitespace, and name every missing key.
- The schema lists them under `required` and sets no `minLength`: the default is `""`, which a
  minimum would reject. An optional blank value renders no variable.
- `tests/fixtures/operator.yaml` holds invented values. Every suite loads it, except
  `operator_defaults_test.yaml`, which proves the defaults fail. `task lint:helm` and the
  other chart targets read it as a values file, since `--set` turns the postal code into a
  number. Cases are in `operator_test.yaml` and `contact_to_test.yaml`.

## NetworkPolicy

- Both policies render through the `ostendorf-netpol` library chart, a dependency from
  `oci://ghcr.io/ostendorf-cloud/charts` at an exact version. `templates/networkpolicy-*.yaml`
  call `ostendorf-dev.networkPolicy` in `_helpers.tpl`, which builds the rules and hands them
  to the library. `helm dependency build charts/ostendorf.dev` fetches it into `charts/`,
  which is gitignored. `task` does that for every Helm target.
- `networkPolicy.enabled` defaults to true per workload. The values follow the library's
  contract: `dns.to`, `ingressController.from`, `scraper.from`, one `<target>.to` per target,
  `extraIngress` and `extraEgress`. Every `to` and `from` is a raw peer list, a list replaces
  its default as a whole, and an empty list opens the port only. `dns.to` and `scraper.from`
  are the exceptions: an empty list fails the render.
- The frontend's one target is `umami`, the API's are `cvd` and `smtp`. Umami and cvd render
  only while their URL is set, on the port that URL names (`ostendorf-dev.urlPort`). The SMTP
  rule renders only while `config.smtpHost` is set, on `config.smtpPort`. Nothing else is
  allowed.
- The metrics port rule always renders while the policy is on, through the library's
  `scraperRule`, with `service.metricsPort` as its `port`. It admits the scraper on that port
  only, never on the http port. `scraper.from` defaults to the namespace `monitoring`, an
  unverified default. The old `metrics.from` key is gone and the schema rejects it.
- `templates/servicemonitor.yaml` is copied from the library's reference, with a loop over the
  two workloads: one `ServiceMonitor` each, on the port `metrics` and the path `/metrics`. It
  selects the metrics Service by the selector labels plus `app.kubernetes.io/component: metrics`.
  It renders nothing while `metrics.serviceMonitor.enabled` is false, the default.
- Each workload has a `<fullname>-metrics` Service (`templates/service-metrics-*.yaml`): ClusterIP,
  the port `metrics` only, the component label `metrics`. The main Service carries `http` only
  and never that label. `tests/service_test.yaml` and `tests/service_metrics_test.yaml` hold it.
- A values override of a default list is asserted to replace it, not to merge into it.
- `values.schema.json` rejects a key the contract does not know, so an old key fails early.

## Checks

- `task lint:helm` lints the default values and each documented combination.
- `task test:helm` runs helm-unittest. `helm lint` cannot see a render-time `fail`, so every
  guard has a `failedTemplate` case.
- `task validate:kubeconform` validates the rendered output. It reads the CRDs catalog over
  the network for `HTTPRoute`.
- `task test:chart-install` builds both images, installs the chart in a kind cluster with
  `helm install --wait` and checks each workload's policy. It runs in the `chart-install` CI
  job, not in `task check`, because it needs a container engine.
- A change to `values.yaml` changes `values.schema.json` and the values table in the chart
  `README.md` with it.
