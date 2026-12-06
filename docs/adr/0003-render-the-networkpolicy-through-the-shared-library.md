# 0003 Render the NetworkPolicy through the shared library

- Status: proposed
- Date: 2026-11-30
- Supersedes: the NetworkPolicy part of
  [0002](0002-split-the-site-into-two-images.md)
- Concept: [ostendorf.dev content](../concepts/ostendorf-dev.md)

## Context

- Owner decision of 2026-11-29: every chart of the organisation uses one NetworkPolicy contract,
  on by default, with an install test.
- The `ostendorf-netpol` library chart holds that contract. Its values are `dns.to`,
  `<target>.to`, `extraIngress` and `extraEgress`, each a raw NetworkPolicy peer list.
- ADR 0002 had the policy off by default, DNS egress only while Umami is set, and a required
  destination for each target. Its own values did not follow the contract.
- The library leaves a namespace default deny policy to the cluster repository. A chart
  carries its own policy.
- A policy does nothing on a cluster whose CNI does not enforce it, with no error either way.

## Decision

The chart renders the NetworkPolicy of each workload through the `ostendorf-netpol` library
chart, on by default, and takes its values from the library's contract. The details:

- DNS egress is always open, port 53 over UDP and TCP, to CoreDNS by default. An empty
  `dns.to` fails the render, because an egress policy with no DNS rule stops every lookup.
- The http port admits any source while `ingressController.from` is empty, which is the
  default. The operator narrows it by naming the controller or `Gateway`.
- An empty `to` opens only the target port, to any destination. Umami and cvd each have a
  target, rendered only while their URL is set, on the port that URL names.
- The old per part keys are gone: `namespaceSelector`, `podSelector`, `cidr` and `port` under
  the targets, `ingressController`, `metrics` and `dns`. The values schema rejects them, so
  an old values file fails early.

## Amendment of 2026-12-04

Issue 114 moves the port rule for the then so called admin port to the library's
`scraperRule`, from `ostendorf-netpol` 0.2.0. The decision above stays, with this change:

- `networkPolicy.metrics.from` is replaced by `networkPolicy.scraper.from`. The schema rejects
  the old key, so an old values file fails early.
- The rule is no longer opt in. It renders while the policy is on, and the default source is
  every pod of the namespace `monitoring`. That namespace is an unverified default.
- An empty `scraper.from` fails the render, because the rule would admit every source to the
  admin port.
- The chart also ships an optional `ServiceMonitor` per workload, off by default.

## Amendment of 2026-12-06

Issue 129 moves the metrics port onto its own Service. This also covers the Service part of
[0002](0002-split-the-site-into-two-images.md). The history above stays as written. It says
admin port where the port is now called the metrics port.

- govue v0.17.0 renames the second listener from admin to metrics and `ADMIN_ADDR` to
  `METRICS_ADDR`, with no alias. The port is 9090 in every image, in compose and in the chart.
- The container port and the Service port are named `metrics`. The main Services carry `http`
  only.
- Each workload has a `<fullname>-metrics` Service of type `ClusterIP` with the port `metrics`
  only and the label `app.kubernetes.io/component: metrics`. The main Service never carries it.
- The `ServiceMonitor` selects the metrics Service by the selector labels plus that label.
- `ostendorf-netpol` moves to 0.4.0. The scraper rule takes `service.metricsPort` as its port
  and admits the scraper on that port only, never on the http port.
- `service.adminPort` is now `service.metricsPort`, default 9090.

## Consequences

- Good: one contract for every chart, one place to fix a policy, and an install test that
  checks the policy of each workload.
- Good: a default install is not left open. Egress is limited to DNS and the targets that
  are configured.
- Bad: the policy does not deny by default on the http port. A default install admits any
  source in the cluster until the operator sets `ingressController.from`.
- Bad: DNS egress is open even where the pod resolves nothing, the frontend without Umami.
  An empty `to` is wide too. It opens the target port to any destination until the
  operator names one.
- Bad: a cluster that set the old keys must rewrite its values, and an upgrade adds a policy
  to an install that had none.
- Bad: a default install admits the namespace `monitoring` on the admin port. A collector in
  another namespace is blocked silently until the operator overrides `scraper.from`.
- Bad: the chart now needs the library package from ghcr at build, lint and publish time.

## Alternatives considered

- Keep the own template and the default off. Lost: it leaves this chart outside the contract
  and a fix to the library would not reach it.
- Render through the library but keep `ingressController` required. Lost: no default fits
  every cluster, so every default render would fail. The wide default is documented instead.
- Drop the DNS rule while Umami is unset. Lost: the library always renders the DNS rule, and
  one rule order for every chart is part of the contract.
- Keep the per part keys and map them onto the library. Lost: two shapes for one policy, and
  a second schema to keep in step with the library's.
- No policy in the chart, left to a namespace default deny. Lost: the owner decision wants a
  policy in every chart, and the chart cannot test a policy it does not own.
