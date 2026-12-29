# ostendorf.dev

The developer site of Simon Ostendorf. A prerendered Nuxt site in `apps/site`, served by static-server, and a Go API for the project and CV data and a contact form in `cmd/api` with its spec in `api/openapi.yaml`. Both are images (`build/site`, `build/api`) and run through the chart `charts/ostendorf-dev`.

- The site has no contact form at present. The API and the chart still support one.
- `apps/site/data/cv` is generated from the version of `ostendorf-cloud/cv` in `go.mod` by `task generate:cv` and is not in git. In the browser the API replaces it with fresh data from `cvd`, see `CONTRIBUTING.md`.
- Conventions come from the plugin `ostendorf-cloud-skills`. Read the skill of the topic before you change it.
- `task check` runs every check. Each check is `task check:<name>` and has one CI job of the same name.
- The code is Apache-2.0, the content is all rights reserved. A new content file goes into `NOTICE`, and into `EXEMPT_PATHS` of `scripts/license_files.py` when the license check covers its type.
- Run-time settings are placeholders in the build and static-server variables at start. A setting never goes into the repository, and the contact address least of all.
- Every visible text is a key in both `apps/site/i18n/locales` files.
- Colors are tokens in `apps/site/app/assets/css/site.css`. A change records its contrast.
- The API keeps no message, address or name, and no log line holds one. Its secrets come from files only.
- Commits are Conventional Commits, signed and signed off, with no AI attribution.
