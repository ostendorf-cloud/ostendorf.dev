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
- `config.cvd.url` is required and has no default: the public name of `cvd` is undecided, so
  the chart names no host. `templates/deployment-api.yaml` fails the whole render without it,
  and every `helm lint` or `helm template` call, and every suite that renders the API
  Deployment, sets it. A schema `minLength` would break the default render, so a template
  guard holds it.

## NetworkPolicy

- `enabled` defaults to false per workload: the ingress controller's `namespaceSelector` has
  no default that fits every cluster, and enabling without it fails the render.
- The API's egress is DNS to kube-dns and `cvd`. `api.networkPolicy.cvd` needs a `cidr`, a
  `namespaceSelector` or a `podSelector` when the policy is enabled, and the render fails
  without one.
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
