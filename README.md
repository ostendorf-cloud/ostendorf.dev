<div align="center">

# ostendorf.dev

**The developer site of Simon Ostendorf: a static Nuxt site in English and German, served by static-server**

[![License](https://img.shields.io/badge/license-Apache--2.0-00656e?style=flat-square&labelColor=24292f)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/ostendorf-cloud/ostendorf.dev/check.yaml?label=CI&style=flat-square&labelColor=24292f)](https://github.com/ostendorf-cloud/ostendorf.dev/actions/workflows/check.yaml)
[![Scorecard](https://img.shields.io/ossf-scorecard/github.com/ostendorf-cloud/ostendorf.dev?label=scorecard&style=flat-square&labelColor=24292f)](https://scorecard.dev/viewer/?uri=github.com/ostendorf-cloud/ostendorf.dev)

**[🤝 Contributing](CONTRIBUTING.md)** · **[🔒 Security](SECURITY.md)** · **[📦 Chart](charts/ostendorf-dev/README.md)**

</div>

---

## ✨ What it is

The home page, imprint and privacy policy are available in two languages (`en-US` and `de-DE`) with a light, dark and system theme. The home page shows the work on each layer of the stack with client work and own projects, the positions and degrees, the tools and the ways to write. It has no tracking and no request to another origin. A tool shows its official logo only where the rules of its owner allow that without asking, and `apps/site/logos.md` lists source and rule for each.

Nuxt prerenders the pages as static files. The image `ghcr.io/ostendorf-cloud/ostendorf-dev-site` serves them with [static-server](https://github.com/ostendorf-cloud/static-server) and the Helm chart `ostendorf-dev` runs the image in a cluster.

| | Light | Dark |
| --- | --- | --- |
| First view | <img src=".github/assets/site/first-view-light.png" alt="First view, light theme" width="420"> | <img src=".github/assets/site/first-view-dark.png" alt="First view, dark theme" width="420"> |
| Layers of the stack | <img src=".github/assets/site/layers-light.png" alt="Layers of the stack, light theme" width="420"> | <img src=".github/assets/site/layers-dark.png" alt="Layers of the stack, dark theme" width="420"> |
| Page on a phone | <img src=".github/assets/site/phone-light.png" alt="Page on a phone, light theme" width="220"> | <img src=".github/assets/site/phone-dark.png" alt="Page on a phone, dark theme" width="220"> |

## 🚀 Quick start

```sh
mise install
task dev
```

The site answers on <http://127.0.0.1:3000>. `task dev` also runs the API of the contact form on `127.0.0.1:8080` and Mailpit, a local mail server, on <http://127.0.0.1:8025>.

To run the built images as they run in the cluster, use `task up` and `task down`. A gateway on <http://localhost:3000> sends `/api` to the API and everything else to the site, so the browser sees one origin as it does in the cluster. The challenge key of this setup is a fixed development value in `build/compose/challenge-key`. Never use it elsewhere.

## ⚙️ Settings

The image is built once. These values are set when the container starts, so one image serves every environment. An empty link address hides the link. To use the built-in legal pages, set the two footer links to the full addresses of `/imprint` and `/privacy` under the public URL. Each page opens in the language the visitor chose or, without a choice, in the browser language.

The legal pages show their text only when you supply the operator’s name, street, postal code, city and email address. Otherwise they show a title and a notice about missing details. Use up to 200 ASCII characters per operator field. Supply the values at deployment.

Leave a privacy variable empty to omit its section. Any nonempty value, even `false`, enables it. Choose at most one hosting option. If you set both, the rented server takes precedence.

| Variable | What it does |
| --- | --- |
| `STATIC_SERVER_PUBLIC_URL` | The address of the site. It sets the canonical links, the sitemap and the base path. |
| `STATIC_SERVER_VAR_REPOSITORY_URL` | The source link in the footer. The default is `https://github.com/ostendorf-cloud/ostendorf.dev`. An empty value removes the link. |
| `STATIC_SERVER_VAR_IMPRINT_URL` | The imprint page, linked in the footer. |
| `STATIC_SERVER_VAR_PRIVACY_URL` | The privacy page, linked in the footer. |
| `STATIC_SERVER_VAR_CONTACT_EMAIL` | The mail address in the contact section, shown as a `mailto:` link. The repository holds no address. |
| `STATIC_SERVER_VAR_OPERATOR_NAME` | Name of the operator. |
| `STATIC_SERVER_VAR_OPERATOR_STREET` | Street and house number. |
| `STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE` | Postal code. |
| `STATIC_SERVER_VAR_OPERATOR_CITY` | City. |
| `STATIC_SERVER_VAR_OPERATOR_EMAIL` | Email address for the legal pages, independent of the contact section. |
| `STATIC_SERVER_VAR_OPERATOR_COUNTRY` | Optional country on the English pages. |
| `STATIC_SERVER_VAR_OPERATOR_PHONE` | Optional phone number. |
| `STATIC_SERVER_VAR_OPERATOR_REPRESENTATIVE` | Optional representative. |
| `STATIC_SERVER_VAR_OPERATOR_REGISTER` | Optional register entry. |
| `STATIC_SERVER_VAR_OPERATOR_VAT_ID` | Optional VAT identification number. |
| `STATIC_SERVER_VAR_OPERATOR_CONTENT_RESPONSIBLE` | Person responsible for the content if different from the operator. |
| `STATIC_SERVER_VAR_OPERATOR_DATA_PROTECTION` | Optional contact for data protection questions. |
| `STATIC_SERVER_VAR_PRIVACY_SELF_HOSTING` | Hosting on your own hardware in Germany and retention of server logs. |
| `STATIC_SERVER_VAR_PRIVACY_HETZNER_HOSTING` | Hosting on a server rented from Hetzner in Germany or Finland and server logs. |
| `STATIC_SERVER_VAR_PRIVACY_CLOUDFLARE` | Cloudflare proxy with TLS to the server. Leave empty for DNS alone. |
| `STATIC_SERVER_VAR_PRIVACY_HETZNER_MAIL` | Mail server you operate on a rented Hetzner server. |

The [chart](charts/ostendorf-dev/README.md) takes the addresses from `site.repositoryUrl`, `imprintUrl`, `privacyUrl` and `contactEmail`. Set the operator fields under `operator`. The chart takes booleans for `privacySelfHosting`, `privacyHetznerHosting`, `privacyCloudflare` and `privacyHetznerMail` and sends an empty string for each disabled option.

## 📬 Contact form

The site has no contact form at present. The API in `cmd/api`, described in [api/openapi.yaml](api/openapi.yaml), and the chart still support one, so it can return. The API sends each message as one plain text mail through your SMTP server, with the address of the sender in the `Reply-To` header. It stores no message, no address and no name.

The chart runs the API when `api.enabled` is `true`, and routes `/api` of the site host to it. The API runs as one replica: the limits and the record of used challenges live in its memory.

1. Create a Secret in the namespace of the release. It needs the key `challenge-key`, and `smtp-password` when the SMTP server needs a login. The challenge key is at least 32 random bytes. `challenge-key-previous` is optional and holds the former key while you rotate it.
2. Set `api.enabled`, `api.secretName`, `api.contactTo`, `api.smtpHost`, `api.smtpPort`, `api.smtpTls` (`starttls` on port 587 or `tls` on port 465) and `api.smtpUsername`. The repository holds no address, so `api.contactTo` has no default.
3. Name the proxies in front of the API in `api.trustedProxies`, as CIDR ranges. The pod range of your ingress controller belongs there. Without it every visitor shares the address of the proxy and one rate limit.
4. Pin the address of the mail server in `api.networkPolicySmtpTo`. A network policy cannot match a host name, so an empty list allows any address on the SMTP port.

The API reads its secrets only from files. The settings carry the prefix `OSTENDORF_DEV_API_`:

| Variable | What it does |
| --- | --- |
| `SITE_URL` | The public address of the site, which may have a path. Only its origin counts. The API accepts a message only with this `Origin`. Required. |
| `CONTACT_TO` | The address that receives every message. |
| `CONTACT_FROM` | The sender of the mails. The default is `ostendorf.dev <no-reply@ostendorf.cloud>`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS`, `SMTP_USERNAME` | The mail server. A connection without TLS is refused unless the host is a loopback address or `SMTP_INSECURE` is `true`. |
| `SMTP_PASSWORD_FILE` | The file with the SMTP password. A plain `SMTP_PASSWORD` is refused. |
| `CHALLENGE_KEY_FILE`, `CHALLENGE_KEY_PREVIOUS_FILE` | The files with the key of the proof of work and the former key. |
| `TRUSTED_PROXIES` | CIDR ranges of the proxies whose `X-Forwarded-For` header counts. |
| `LISTEN_ADDR`, `METRICS_ADDR`, `LOG_LEVEL` | The address of the API, the address of the Prometheus endpoint (empty turns it off) and the log level. |

Without `CONTACT_TO`, `SMTP_HOST` or a challenge key the API still starts and answers `503 not_configured`. Its logs hold no name, address, message or client address. The [chart README](charts/ostendorf-dev/README.md) lists every value.

## 🛠️ Development

To set up the checks and send a change, see [CONTRIBUTING](CONTRIBUTING.md).

## 📄 License

The code is under the [Apache License 2.0](LICENSE). The content of the site (texts, pictures, mark and personal data) is all rights reserved, and [NOTICE](NOTICE) lists its files.
