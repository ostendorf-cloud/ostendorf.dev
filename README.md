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

The site is prerendered with Nuxt, so it is a folder of files. The image `ghcr.io/ostendorf-cloud/ostendorf-dev-site` serves them with [static-server](https://github.com/ostendorf-cloud/static-server) and the Helm chart `ostendorf-dev` runs the image in a cluster. The site has a home page and a contact page in two languages (`en-US` and `de-DE`) and a light, dark and system theme. It has no tracking and no request to another origin.

The contact form posts to a small Go API in `cmd/api`, described in [api/openapi.yaml](api/openapi.yaml). The API sends each message as one plain text mail through your SMTP server. It stores no message, no address and no name, and it uses no third party: the spam protection is a signed proof of work that the browser solves, a honeypot field, a limit per client and a ceiling of mails per hour. The `mailto:` link on the home page stays as the second way to write.

## 🚧 Status

The home page and the contact form exist. Projects and skills follow in later pull requests.

## 🚀 Quick start

```sh
mise install
task dev
```

The site answers on <http://127.0.0.1:3000>. `task dev` also runs the API on `127.0.0.1:8080` and Mailpit, a local mail server. Open <http://localhost:3000/en-US/contact>, send a message and read the mail on <http://127.0.0.1:8025>. The visitor address is in the `Reply-To` header.

To run the built images as they run in the cluster, use `task up` and `task down`. A gateway on <http://localhost:3000> sends `/api` to the API and everything else to the site, so the browser sees one origin as it does in the cluster. The challenge key of this setup is a fixed development value in `build/compose/challenge-key`. Never use it elsewhere.

## ⚙️ Settings

The image is built once. These values are set when the container starts, so one image serves every environment. A setting that is empty leaves its link out of the page.

| Variable | What it does |
| --- | --- |
| `STATIC_SERVER_PUBLIC_URL` | The address of the site. It sets the canonical links, the sitemap and the base path. |
| `STATIC_SERVER_VAR_REPOSITORY_URL` | The source link in the footer. The default is `https://github.com/ostendorf-cloud/ostendorf.dev`. An empty value removes the link. |
| `STATIC_SERVER_VAR_IMPRINT_URL` | The imprint page, linked in the footer. |
| `STATIC_SERVER_VAR_PRIVACY_URL` | The privacy page, linked in the footer. |
| `STATIC_SERVER_VAR_CONTACT_EMAIL` | The address of the `mailto:` link on the home page. The repository holds no address. |

The chart sets them from the values `repositoryUrl`, `imprintUrl`, `privacyUrl` and `contactEmail`, see the [chart README](charts/ostendorf-dev/README.md).

## 📬 Contact form

The chart runs the API when `api.enabled` is `true`, and routes `/api` of the site host to it. Without it the form says that it is not available and offers the email link. The API runs as one replica: the limits and the record of used challenges live in its memory.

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
