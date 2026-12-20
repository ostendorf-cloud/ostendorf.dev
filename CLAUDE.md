# ostendorf.dev

The developer site of Simon Ostendorf. A prerendered Nuxt site in `apps/site`, served by static-server, packaged as `build/site` and the chart `charts/ostendorf-dev`.

- Conventions come from the plugin `ostendorf-cloud-skills`. Read the skill of the topic before you change it.
- `task check` runs every check. Each check is `task check:<name>` and has one CI job of the same name.
- Run-time settings are placeholders in the build and static-server variables at start. A setting never goes into the repository, and the contact address least of all.
- Every visible text is a key in both `apps/site/i18n/locales` files.
- Colors are tokens in `apps/site/app/assets/css/site.css`. A change records its contrast.
- What the site stores in the browser is in `privacy.yaml`. Change both together.
- Commits are Conventional Commits, signed and signed off, with no AI attribution.
