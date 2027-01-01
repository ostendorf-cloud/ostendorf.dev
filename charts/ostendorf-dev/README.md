# ostendorf-dev chart

The site ostendorf.dev, served by static-server.

The chart deploys the site ostendorf.dev. The image starts from the static-server base image, so it runs read-only as user 65532 and needs no volume.

Neither routing resource is created by default. Turn on `ingressEnabled` or `httpRouteEnabled` and give the site a host. The public address of the site is a setting of the running image, so one image runs in every layout.

## Legal pages

Set `imprintUrl` and `privacyUrl` to full addresses. For example, a site at `https://example.com/site` can link to `https://example.com/site/imprint` and `https://example.com/site/privacy`. Each empty address hides its footer link. You can also link to your own pages.

All fields under `operator` are optional. The built-in pages show their text only when you set `name`, `street`, `postalCode`, `city` and `email` together. Otherwise the visitor sees a title and a notice about missing details. Each field takes up to 200 ASCII characters. Set `contactEmail` separately to show the email link on the home page.

Enable only the sections that apply to the deployment. Set `privacySelfHosting` for your own hardware or `privacyHetznerHosting` for a rented server in the European Union. Both include server logs. If both are on, the rented server takes precedence. Set `privacyCloudflare` for a Cloudflare proxy with TLS to the server and `privacyHetznerMail` for a mail server you run at Hetzner. The chart sends `true` for each enabled setting and an empty string for each disabled one.

When `contactEmail` and `operator.email` have different domains, the privacy page also says that mail to `contactEmail` is stored in a mailbox at Microsoft 365. Use a `contactEmail` on another domain only when its mailbox is at Microsoft 365.

## Host of the API

Set `api.ingressHost` to give the API its own host, for example `api.example.com`. The chart then creates a second Ingress or HTTPRoute, and the page calls `https://api.example.com/v1/...`. The API allows the origin of the site by CORS and no other origin. The content security policy of the page names the API host.

- `api.ingressTlsSecret`: the TLS Secret of the Ingress. An HTTPRoute uses the certificate of your Gateway.
- `api.ingressAnnotations`: extra annotations of this Ingress.

The page calls the API over `https` when the site has an `https` address or `api.ingressTlsSecret` is set.

Without `api.ingressHost` the Ingress and the HTTPRoute of the site send `{site.ingressPath}/api` to the API Service. The HTTPRoute cuts the prefix off.

## Project and CV data

The pages hold the projects and the CV data of their build. For data that is newer than the image, the API reads the CV service `cvd` and the browser asks the API. Turn it on with `api.enabled` and these values:

- `api.cvdUrl`: the `https` address of `cvd`. It can be an address inside a private network.
- `api.cvdTokenSecretName`: an existing Secret with the reader token under the key `token`. Name another key in `api.cvdTokenSecretKey`. The chart mounts the Secret read-only at `/run/secrets/cvd/`.
- `site.publicUrl` or `site.ingressHost`: the address of the site.

With `networkPolicyEnabled` the API may only resolve names and connect to the port of `api.cvdUrl`. Pin the address of `cvd` in `api.networkPolicyCvdTo`, for example `[{ipBlock: {cidr: 192.0.2.20/32}}]`. Empty allows any address on that port.

## Contact form

The API can also take the messages of a contact form, with or without `cvd`. Turn it on with `api.enabled` and these values:

- `api.contactTo`: the address that receives every message.
- `api.smtpHost`, `api.smtpPort` and `api.smtpTls`: the mail server. Port 587 with `starttls` is the default, port 465 goes with `tls`.
- `api.secretName`: an existing Secret with the key `challenge-key` and, when `api.smtpUsername` is set, `smtp-password`. Add `challenge-key-previous` and turn on `api.challengeKeyPreviousEnabled` to rotate the key. The chart mounts the Secret read-only as files at `/run/secrets/api/`. A secret never goes into an environment variable.
- `site.publicUrl` or `site.ingressHost`: the address of the site. The API accepts submissions only from this origin.

The API runs as one pod, because its limits and its record of used challenges live in memory.

The API sees the address of the ingress controller, not the one of the visitor, unless it trusts the proxy header. Put the pod range of your ingress controller in `api.trustedProxies`. Without it all visitors share one rate limit.

With `networkPolicyEnabled` the contact form adds a rule for `api.smtpPort`. A network policy cannot match a host name. Pin the address of your mail server in `api.networkPolicySmtpTo`, for example `[{ipBlock: {cidr: 192.0.2.10/32}}]`. Empty allows any address on that port.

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
| api.contactTo | string | `""` | Address that receives every message. Required when the contact form is configured. The repository holds no address. |
| api.cvdRefreshInterval | string | `""` | Interval between cvd refreshes, for example `10m` (`1m` to `24h`). Empty means the default of the API (`10m`). |
| api.cvdTokenSecretKey | string | `"token"` | Key in `api.cvdTokenSecretName` holding the cvd reader token. |
| api.cvdTokenSecretName | string | `""` | Name of an existing Secret with the cvd reader token under `api.cvdTokenSecretKey`. Mounted read-only at `/run/secrets/cvd/`. |
| api.cvdUrl | string | `""` | Base HTTPS address of the private cvd service, for example `https://cvd.ostendorf.cloud`. Requires `api.cvdTokenSecretName`. |
| api.enabled | bool | `false` | Run the API (site data from cvd, the contact form, or both) and route `api.ingressHost`, or without it `/api` of the site host, to it. Off by default. |
| api.extraEnv | list | `[]` | Extra environment variables of the container, as a list of Kubernetes `env` entries. A name that the chart sets itself, a name of a secret setting and `GODEBUG` fail the install. Use the values of the chart for these settings. |
| api.hardeningEnabled | bool | `true` | Container hardening: user 65532 that is not root, read-only root file system, no capabilities, no privilege escalation and seccomp `RuntimeDefault`. With it off the chart sets no security context of its own and `podSecurityContext` and `securityContext` apply. With it on they must be empty, and the schema rejects any other value. |
| api.imageDigest | string | `""` | Image digest, for example `sha256:...`. It wins over the tag. |
| api.imagePullPolicy | string | `"IfNotPresent"` | Image pull policy. |
| api.imageRepository | string | `"ghcr.io/ostendorf-cloud/ostendorf-dev-api"` | Image repository. |
| api.imageTag | string | `""` | Image tag. Empty means the `appVersion` of the chart. |
| api.ingressAnnotations | object | `{}` | Extra annotations of the Ingress of `api.ingressHost`. |
| api.ingressHost | string | `""` | Host of the API with an Ingress and an HTTPRoute of its own, for example `api.example.com`. The page then calls `/v1` on this host, and the API allows the origin of the site by CORS. It must differ from the host of the site. Empty keeps the API on the host of the site below `/api`. |
| api.ingressTlsSecret | string | `""` | Name of the TLS Secret of the Ingress of `api.ingressHost`. The page calls the API over `https` when this is set or when the address of the site is `https`. |
| api.logLevel | string | `"info"` | Log level: `debug`, `info`, `warn` or `error`. |
| api.mailBurst | string | `""` | Burst of the ceiling of mails for all clients. Empty means the default of the API. |
| api.mailPeriod | string | `""` | Period in which the mail ceiling refills one token. Empty means the default of the API. |
| api.metricsEnabled | bool | `false` | Turn on the Prometheus endpoint of the API, with a Service of its own. With `networkPolicyEnabled` only the sources in `networkPolicyMetricsFrom` may reach it. |
| api.networkPolicyCvdTo | list | `[]` | `to` entries for the cvd egress rule of the network policy. Empty allows any address on the cvd port. |
| api.networkPolicySmtpTo | list | `[]` | `to` entries for the SMTP port of the egress rule of the network policy, for example an `ipBlock` with the address of your mail server. A network policy cannot match a host name, so pin the address here. Empty allows any address on the SMTP port. |
| api.nodeSelector | object | `{}` | Node selector. |
| api.podAnnotations | object | `{}` | Annotations of the pod. |
| api.podLabels | object | `{}` | Labels of the pod. |
| api.podSecurityContext | object | `{}` | Security context of the pod. It applies only when `hardeningEnabled` is `false`. |
| api.replicaCount | int | `1` | Number of pods. It is always 1: the rate limits and the record of used challenges live in the memory of the process, and the schema rejects any other number. |
| api.resources | object | `{}` | Resources of the container. Empty means none are set. For example `{requests: {cpu: 10m, memory: 16Mi}, limits: {memory: 64Mi}}`. |
| api.secretName | string | `""` | Name of an existing Secret with the keys `challenge-key`, `smtp-password` (only when `smtpUsername` is set) and, when `challengeKeyPreviousEnabled` is on, `challenge-key-previous`. The chart mounts it read-only as files at `/run/secrets/api/`. A secret never goes into an environment variable. |
| api.securityContext | object | `{}` | Security context of the container. It applies only when `hardeningEnabled` is `false`. |
| api.smtpHost | string | `""` | Host name of the SMTP server. Required when the contact form is configured. |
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
| imprintUrl | string | `""` | Full address of the imprint, for example https://example.com/imprint. Empty hides the footer link. |
| ingressAnnotations | object | `{}` | Annotations of every Ingress. |
| ingressClassName | string | `""` | Ingress class name. Empty means the default class of the cluster. |
| ingressEnabled | bool | `false` | Create an Ingress when the site has a host. |
| nameOverride | string | `""` | Override of the chart name. |
| networkPolicyEnabled | bool | `false` | Create a NetworkPolicy for the site. |
| networkPolicyIngressFrom | list | `[]` | `from` entries for the site port. Empty allows every source. |
| networkPolicyMetricsFrom | list | `[]` | `from` entries for the metrics port. Empty creates no rule for the port, so no source may reach it. |
| operator | object | `{"city":"","contentResponsible":"","country":"","dataProtection":"","email":"","name":"","phone":"","postalCode":"","register":"","representative":"","street":"","vatId":""}` | The legal pages show their text only when name, street, postalCode, city and email are all set. Use ASCII. |
| operator.city | string | `""` | City. |
| operator.contentResponsible | string | `""` | Person responsible for the content in the sense of Section 18(2) MStV, when it is not the operator. An empty value removes the line. |
| operator.country | string | `""` | Country. An empty value removes the line. |
| operator.dataProtection | string | `""` | Contact for questions about data protection, shown in the privacy policy. An empty value removes the line. |
| operator.email | string | `""` | Email address. The legal pages use this address independently of contactEmail. |
| operator.name | string | `""` | Name of the operator. |
| operator.phone | string | `""` | Phone number. An empty value removes the line. |
| operator.postalCode | string | `""` | Postal code. |
| operator.register | string | `""` | Register entry. An empty value removes the section. |
| operator.representative | string | `""` | Representative. An empty value removes the line. |
| operator.street | string | `""` | Street and number. |
| operator.vatId | string | `""` | VAT identification number. An empty value removes the section. |
| privacyCloudflare | bool | `false` | Describe the Cloudflare proxy and its TLS connection to the server. |
| privacyHetznerHosting | bool | `false` | Describe hosting on a rented server in the European Union and the server logs. |
| privacyHetznerMail | bool | `false` | Describe email processing on a mail server you run at Hetzner. |
| privacySelfHosting | bool | `false` | Describe hosting on your own hardware in Germany and the retention of server logs. |
| privacyUrl | string | `""` | Full address of the privacy policy, for example https://example.com/privacy. Empty hides the footer link. |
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
