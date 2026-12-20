# ostendorf-dev chart

The site ostendorf.dev, served by static-server.

The chart deploys the site ostendorf.dev. The image starts from the static-server base image, so it runs read-only as user 65532 and needs no volume.

Neither routing resource is created by default. Turn on `ingressEnabled` or `httpRouteEnabled` and give the site a host. The public address of the site is a setting of the running image, so one image runs in every layout.

The footer links to the imprint and the privacy policy from `imprintUrl` and `privacyUrl`. The home page links the email address `contactEmail`. A setting that is empty removes its link, and the repository holds no address.

## Contact form

The contact form needs the contact API, which is off by default. Without it the form page says that the form is not available and offers the email link. Turn it on with `api.enabled` and these values:

- `api.contactTo`: the address that receives every message.
- `api.smtpHost`, `api.smtpPort` and `api.smtpTls`: the mail server. Port 587 with `starttls` is the default, port 465 goes with `tls`.
- `api.secretName`: an existing Secret with the key `challenge-key` and, when `api.smtpUsername` is set, `smtp-password`. Add `challenge-key-previous` and turn on `api.challengeKeyPreviousEnabled` to rotate the key. The chart mounts the Secret read-only as files at `/run/secrets/api/`. A secret never goes into an environment variable.
- `site.publicUrl` or `site.ingressHost`: the address of the site. The API accepts submissions only from this origin.

The Ingress and the HTTPRoute send `{site.ingressPath}/api` on the host of the site to the API Service, so the form and the API share one origin. The HTTPRoute cuts the prefix off. The API runs as one pod, because its limits and its record of used challenges live in memory.

The API sees the address of the ingress controller, not the one of the visitor, unless it trusts the proxy header. Put the pod range of your ingress controller in `api.trustedProxies`. Without it all visitors share one rate limit.

With `networkPolicyEnabled` the API may only resolve names and connect to `api.smtpPort`. A network policy cannot match a host name. Pin the address of your mail server in `api.networkPolicySmtpTo`, for example `[{ipBlock: {cidr: 192.0.2.10/32}}]`. Empty allows any address on that port.

```sh
helm install ostendorf-dev oci://ghcr.io/ostendorf-cloud/charts/ostendorf-dev \
  --version <version> --values values.yaml
```

## Values

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| api.affinity | object | `{}` | Affinity. |
| api.challengeBurst | string | `""` | Burst of the challenge limit per client. Empty means the default of the API. |
| api.challengeKeyPreviousEnabled | bool | `false` | The Secret holds the key `challenge-key-previous`, a former challenge key that only verifies. Use it to rotate the key without refusing the challenges that are in flight. |
| api.challengePeriod | string | `""` | Period in which the challenge limit refills one token, for example `10s`. Empty means the default of the API. |
| api.contactFrom | string | `""` | Sender address of the mails, for example `ostendorf.dev <no-reply@example.com>`. Empty means the default of the API. |
| api.contactTo | string | `""` | Address that receives every message. Required when the API is enabled. The repository holds no address. |
| api.enabled | bool | `false` | Run the contact API and route `/api` of the site host to it. Off by default: the form then shows that it is not available. |
| api.extraEnv | list | `[]` | Extra environment variables of the container, as a list of Kubernetes `env` entries. A name that the chart sets itself, a name of a secret setting and `GODEBUG` fail the install. Use the values of the chart for these settings. |
| api.hardeningEnabled | bool | `true` | Container hardening: user 65532 that is not root, read-only root file system, no capabilities, no privilege escalation and seccomp `RuntimeDefault`. With it off the chart sets no security context of its own and `podSecurityContext` and `securityContext` apply. With it on they must be empty, and the schema rejects any other value. |
| api.imageDigest | string | `""` | Image digest, for example `sha256:...`. It wins over the tag. |
| api.imagePullPolicy | string | `"IfNotPresent"` | Image pull policy. |
| api.imageRepository | string | `"ghcr.io/ostendorf-cloud/ostendorf-dev-api"` | Image repository. |
| api.imageTag | string | `""` | Image tag. Empty means the `appVersion` of the chart. |
| api.logLevel | string | `"info"` | Log level: `debug`, `info`, `warn` or `error`. |
| api.mailBurst | string | `""` | Burst of the ceiling of mails for all clients. Empty means the default of the API. |
| api.mailPeriod | string | `""` | Period in which the mail ceiling refills one token. Empty means the default of the API. |
| api.metricsEnabled | bool | `false` | Turn on the Prometheus endpoint of the API, with a Service of its own. With `networkPolicyEnabled` only the sources in `networkPolicyMetricsFrom` may reach it. |
| api.networkPolicySmtpTo | list | `[]` | `to` entries for the SMTP port of the egress rule of the network policy, for example an `ipBlock` with the address of your mail server. A network policy cannot match a host name, so pin the address here. Empty allows any address on the SMTP port. |
| api.nodeSelector | object | `{}` | Node selector. |
| api.podAnnotations | object | `{}` | Annotations of the pod. |
| api.podLabels | object | `{}` | Labels of the pod. |
| api.podSecurityContext | object | `{}` | Security context of the pod. It applies only when `hardeningEnabled` is `false`. |
| api.replicaCount | int | `1` | Number of pods. It is always 1: the rate limits and the record of used challenges live in the memory of the process, and the schema rejects any other number. |
| api.resources | object | `{}` | Resources of the container. Empty means none are set. For example `{requests: {cpu: 10m, memory: 16Mi}, limits: {memory: 64Mi}}`. |
| api.secretName | string | `""` | Name of an existing Secret with the keys `challenge-key`, `smtp-password` (only when `smtpUsername` is set) and, when `challengeKeyPreviousEnabled` is on, `challenge-key-previous`. The chart mounts it read-only as files at `/run/secrets/api/`. A secret never goes into an environment variable. |
| api.securityContext | object | `{}` | Security context of the container. It applies only when `hardeningEnabled` is `false`. |
| api.smtpHost | string | `""` | Host name of the SMTP server. Required when the API is enabled. |
| api.smtpPort | int | `587` | Port of the SMTP server: 587 for `starttls`, 465 for `tls`. |
| api.smtpTls | string | `"starttls"` | Transport security of the SMTP connection: `starttls` or `tls`. |
| api.smtpUsername | string | `""` | User name of the SMTP login. Empty means no login. |
| api.submitBurst | string | `""` | Burst of the submission limit per client. Empty means the default of the API. |
| api.submitPeriod | string | `""` | Period in which the submission limit refills one token. Empty means the default of the API. |
| api.tolerations | list | `[]` | Tolerations. |
| api.trustedProxies | list | `[]` | Networks of the proxies in front of the API whose `X-Forwarded-For` header counts, as a list of CIDR ranges. The pod range of your ingress controller belongs here. Empty trusts no header: every visitor then shares the address of the proxy and one rate limit. |
| contactEmail | string | `""` | Email address of the email link on the home page. Empty means no link. The repository holds no address. |
| fullnameOverride | string | `""` | Override of the base name of the resources. |
| httpRouteEnabled | bool | `false` | Create an HTTPRoute of the Gateway API when the site has a host. |
| httpRouteParentRefs | list | `[]` | Parent references of the HTTPRoutes, as a list of `{name, namespace, sectionName}`. |
| imagePullSecrets | list | `[]` | Secrets for pulling the images, as a list of `{name: secret}`. |
| imprintUrl | string | `""` | Address of the imprint, hosted by you. The footer links it. Empty means no link. |
| ingressAnnotations | object | `{}` | Annotations of every Ingress. |
| ingressClassName | string | `""` | Ingress class name. Empty means the default class of the cluster. |
| ingressEnabled | bool | `false` | Create an Ingress when the site has a host. |
| nameOverride | string | `""` | Override of the chart name. |
| networkPolicyEnabled | bool | `false` | Create a NetworkPolicy for the site. |
| networkPolicyIngressFrom | list | `[]` | `from` entries for the site port. Empty allows every source. |
| networkPolicyMetricsFrom | list | `[]` | `from` entries for the metrics port. Empty creates no rule for the port, so no source may reach it. |
| privacyUrl | string | `""` | Address of the privacy policy, hosted by you. The footer links it. Empty means no link. |
| serviceType | string | `"ClusterIP"` | Type of the Service of the site. |
| site.affinity | object | `{}` | Affinity. |
| site.behindTlsProxy | bool | `false` | A proxy ends TLS in front of the server. The server then sends `Strict-Transport-Security`. |
| site.extraEnv | list | `[]` | Extra environment variables of the container, as a list of Kubernetes `env` entries. A name that the chart sets itself, any `STATIC_SERVER_` name except `STATIC_SERVER_VAR_*`, and `GODEBUG` fail the install. Use the values of the chart for these settings. |
| site.hardeningEnabled | bool | `true` | Container hardening: user 65532 that is not root, read-only root file system, no capabilities, no privilege escalation and seccomp `RuntimeDefault`. Turn it off only when your platform needs other settings, for example a user that it assigns. With it off the chart sets no security context of its own and `podSecurityContext` and `securityContext` apply. With it on they must be empty, and the schema rejects any other value. |
| site.imageDigest | string | `""` | Image digest, for example `sha256:...`. It wins over the tag. |
| site.imagePullPolicy | string | `"IfNotPresent"` | Image pull policy. |
| site.imageRepository | string | `"ghcr.io/ostendorf-cloud/ostendorf-dev-site"` | Image repository. |
| site.imageTag | string | `""` | Image tag. Empty means the `appVersion` of the chart. |
| site.ingressAnnotations | object | `{}` | Extra annotations of the Ingress. |
| site.ingressHost | string | `""` | Host of the Ingress and the HTTPRoute. Empty means the site has no route. |
| site.ingressPath | string | `""` | Path prefix of the site on its host. Empty means the root of the host. The path must also be the path in `publicUrl`. |
| site.ingressTlsSecret | string | `""` | Name of the TLS Secret of the Ingress. A Secret of the type `kubernetes.io/tls`. |
| site.logLevel | string | `"info"` | Log level: `debug`, `info`, `warn` or `error`. |
| site.metricsEnabled | bool | `false` | Turn on the Prometheus endpoint of the server, with a Service of its own. The server binds the port to all addresses of the pod, because the Service reaches it through the pod address. It has no sign-in: with `networkPolicyEnabled` only the sources in `networkPolicyMetricsFrom` may reach it, and without a network policy keep the Service off the public network. |
| site.nodeSelector | object | `{}` | Node selector. |
| site.podAnnotations | object | `{}` | Annotations of the pod. |
| site.podLabels | object | `{}` | Labels of the pod. |
| site.podSecurityContext | object | `{}` | Security context of the pod. It applies only when `hardeningEnabled` is `false`. |
| site.publicUrl | string | `""` | Public address of the site with its path, without a trailing slash, for example `https://ostendorf.dev`. Canonical links, the sitemap and `robots.txt` carry it. Empty builds it from `ingressHost`, `ingressPath` and `ingressTlsSecret`, and without a host the image keeps its default. |
| site.replicaCount | int | `1` | Number of pods. |
| site.repositoryUrl | string | `"https://github.com/ostendorf-cloud/ostendorf.dev"` | Address of the source repository. Empty removes the link. |
| site.resources | object | `{}` | Resources of the container. Empty means none are set. For example `{requests: {cpu: 10m, memory: 16Mi}, limits: {memory: 64Mi}}`. |
| site.securityContext | object | `{}` | Security context of the container. It applies only when `hardeningEnabled` is `false`. |
| site.tlsSecretName | string | `""` | Name of a TLS Secret that the pod mounts, so the server itself speaks TLS 1.3. Empty means plain HTTP, for a proxy in front. |
| site.tlsServerName | string | `""` | Name in the certificate of `tlsSecretName`, for `helm test`. The test pod requests the Service by its own name and checks the certificate against this name. Empty means `ingressHost`, and without a host the name of the Service. |
| site.tolerations | list | `[]` | Tolerations. |
| testImage.digest | string | `"sha256:7e4453d5b75226300a567e6b7b865d8c0da503d1550bbf5cd57849d69c8d9d4c"` | Digest of the test image. The default pins the tag. Renovate keeps all three values current. |
| testImage.repository | string | `"curlimages/curl"` | Repository of the image of `helm test`, a small image with `curl`. The test pod requests the Service of the site with it. |
| testImage.tag | string | `"8.24.0"` | Tag of the test image. |
