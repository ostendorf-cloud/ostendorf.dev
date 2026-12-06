# 0002 Split the site into two images

- Status: partly superseded by [0003](0003-render-the-networkpolicy-through-the-shared-library.md)
- Date: 2026-11-28
- Concept: [ostendorf.dev content](../concepts/ostendorf-dev.md)

## Context

- The site was one binary that served the prerendered pages and would also serve the cv data
  and the contact form. Those two jobs differ in state, secrets and how often they change.
- The sibling site ostendorf.tech already runs a frontend and an API as two images from one
  `Dockerfile`, with the Ingress routing `/api`. The browser sees one origin and needs no CORS.
- govue ships a `frontend` package for the prerendered site and an `api` package for JSON
  handlers. Nothing govue provides is built in this repository.
- The images must run natively on amd64 and arm64, with base images pinned by manifest list
  digest.
- The frontend holds no secret today, and the contact form will need secrets and a session.

## Decision

The site is built as two images from one `Dockerfile`, with the final stages `frontend` and
`api`, and one Helm chart installs both behind one route that sends `/api` to the API and
every other path to the frontend. The details:

- `cmd/frontend` embeds the build output and serves it through govue's `frontend`. `cmd/api`
  embeds nothing, and a test fails when it gains a `go:embed` directive.
- One chart, two workloads. Each has its own Deployment, Service, ServiceAccount and
  NetworkPolicy, and the values nest per workload as `frontend.*` and `api.*`.
- The routing paths are fixed in the templates: `/api` to the API, `/` to the frontend. The
  metrics ports are never routed. The decision called them admin ports and kept them on the
  main Service. The amendment of 2026-12-06 in [0003](0003-render-the-networkpolicy-through-the-shared-library.md)
  renames them and moves each to its own Service.
- `FRONTEND_DEV_API_PROXY` lets the frontend forward `/api` in `docker-compose.yaml`. The chart
  never sets it.
- CI builds both images on native runners for both platforms, pushes by digest, merges a
  manifest list and inspects it for both platforms.
- The NetworkPolicy of each workload defaults to off, because the ingress controller's
  namespace has no default that fits every cluster. The frontend has no egress, and so allows
  none, unless `config.umami.url` is set. Then it allows DNS and Umami.

## Consequences

- Good: the API can hold secrets and sessions later while the frontend image holds none, and
  each image rolls out and scales alone.
- Bad: two images, two Deployments and a larger chart and CI matrix to keep in step.
- Bad: the values layout is nested per workload and differs from ostendorf.tech's top level
  API values. A cluster that installed the single image chart must rewrite its values.
- Bad: the frontend's NetworkPolicy has egress rules for DNS and Umami while Umami is
  configured, so it is not deny all then. Without Umami it allows no egress. With Umami it
  needs a `cidr`, a `namespaceSelector` or a `podSelector`.
- Bad: the API has no endpoint yet, so the split ships a workload that answers a JSON 404.
- Bad: a default install has no NetworkPolicy until the operator names the ingress controller.

## Alternatives considered

- Keep one binary and one image. Lost: the contact form's secrets and session store would sit
  in the image that serves every public page.
- Two Dockerfiles. Lost: the web build and the Go dependency layers would be written twice
  and drift, and a named stage shares them.
- A host per workload, for example `api.ostendorf.dev`. Lost: it needs CORS, a second
  certificate and cross origin cookies for the session.
- Two charts. Lost: the routing guard and the shared `config` values need one release, and
  one tag versions both images.
- Top level values for the API, as ostendorf.tech does. Lost: it leaves the frontend values
  and the API values in one flat namespace that collides on `replicaCount`, `image` and
  `resources`.
- A NetworkPolicy of DNS egress only for the frontend. Lost: counting page views would fail,
  and Umami is the site's one outbound call. DNS egress without Umami is also unneeded, since
  the frontend then resolves nothing.
