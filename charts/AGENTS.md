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
  The paths are fixed, not values driven. An admin port is never routed.
- Ingress and HTTPRoute are mutually exclusive. The `fail` guard sits in
  `deployment-frontend.yaml`, the one template that always renders.
- The chart never sets `FRONTEND_DEV_API_PROXY`. `tests/no_dev_proxy_test.yaml` holds that.
- Neither image holds a secret, so no template references a `Secret`.
- `config.cvd.url` is optional and has no default: `cvd` may be reachable only inside the
  operator's network, so the chart names no host. Empty renders no `CVD_URL`, no
  `CVD_CACHE_TTL`, no `CVD_TIMEOUT` and no `cvd` egress rule. The API then starts and its cv
  route answers 503 `not_configured`. `tests/deployment_api_test.yaml` holds both renders.

## NetworkPolicy

- `enabled` defaults to false per workload: the ingress controller's `namespaceSelector` has
  no default that fits every cluster, and enabling without it fails the render.
- While `config.cvd.url` is set, the API's egress is DNS to kube-dns and `cvd`.
  `api.networkPolicy.cvd` needs a `cidr`, a `namespaceSelector` or a `podSelector` when the
  policy is enabled, and the render fails without one.
- Without `config.cvd.url` the API's policy has no egress rule and denies all egress.
- The frontend has no egress rule without `config.umami.url`, so its policy denies all egress.
  While the URL is set it gets DNS and Umami, and then needs a `cidr`, a `namespaceSelector`
  or a `podSelector`.
- A values override of a default map is asserted to replace it, not to merge into it.

## Checks

- `task lint:helm` lints the default values and each documented combination.
- `task test:helm` runs helm-unittest. `helm lint` cannot see a render-time `fail`, so every
  guard has a `failedTemplate` case.
- `task validate:kubeconform` validates the rendered output. It reads the CRDs catalog over
  the network for `HTTPRoute`.
- A change to `values.yaml` changes `values.schema.json` and the values table in the chart
  `README.md` with it.
