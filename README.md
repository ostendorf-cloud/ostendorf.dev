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

The site is prerendered with Nuxt, so it is a folder of files. The image `ghcr.io/ostendorf-cloud/ostendorf-dev-site` serves them with [static-server](https://github.com/ostendorf-cloud/static-server) and the Helm chart `ostendorf-dev` runs the image in a cluster. The site has a home page in two languages (`en-US` and `de-DE`) and a light, dark and system theme. It has no API, no tracking and no request to another origin.

## 🚧 Status

The first slice is the home page. Projects, skills and an API in front of the CV data follow in later pull requests.

## 🚀 Quick start

```sh
mise install
task dev
```

The site answers on <http://127.0.0.1:3000>. To run the built image as it runs in the cluster, use `task up` and `task down`.

## ⚙️ Settings

The image is built once. These values are set when the container starts, so one image serves every environment. A setting that is empty leaves its link out of the page.

| Variable | What it does |
| --- | --- |
| `STATIC_SERVER_PUBLIC_URL` | The address of the site. It sets the canonical links, the sitemap and the base path. |
| `STATIC_SERVER_VAR_REPOSITORY_URL` | The source link in the footer. The default is `https://github.com/ostendorf-cloud/ostendorf.dev`. An empty value removes the link. |
| `STATIC_SERVER_VAR_IMPRINT_URL` | The imprint page, linked in the footer. |
| `STATIC_SERVER_VAR_PRIVACY_URL` | The privacy page, linked in the footer. |
| `STATIC_SERVER_VAR_CONTACT_EMAIL` | The address of the `mailto:` link on the home page. The repository holds no address. |

The chart sets them from the values `repositoryUrl`, `imprintUrl`, `privacyUrl` and `contactEmail`, see the [chart README](charts/ostendorf-dev/README.md). What the site stores in the browser is in [privacy.yaml](privacy.yaml).

## 🛠️ Development

To set up the checks and send a change, see [CONTRIBUTING](CONTRIBUTING.md).

## 📄 License

[Apache License 2.0](LICENSE).
