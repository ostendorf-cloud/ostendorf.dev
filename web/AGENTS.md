# web

`web/` is the Vue single page application, consuming govue's Vue package as a pnpm git
dependency. Nothing govue provides is built here: use its components and composables.

## Layout

- `src/router/index.ts` builds one `vue-router` route per `internal/routes` entry.
  `src/lib/seo.ts` resolves each route's title, meta description and canonical URL the same way.
  Both read the table through `src/lib/routeTable.ts`.
- `src/App.vue` is the page shell: `GovueSkipLink`, `AppHeader` (brand, `GovueNav`,
  `ThemeToggle`), `<router-view>`, `AppFooter`.
- `ThemeToggle.vue` cycles govue's `useTheme` mode (light, dark, system). Do not hand roll it.
- `src/views/HomeView.vue` is the one real page: the predecessor's heading and profile links.
  `NotFoundView.vue` answers every path the route table does not know.
- `ProjectsView.vue` is the project index and `ProjectView.vue` one project. govue's frontend
  serves only prerendered pages, so the route table has one `project` shell and the project is
  named by the query, `?id=<id>`. The shell carries the generic title. `usePageMeta` swaps in
  the project's own title and description in the browser, from `seo.ts`'s `projectMeta`, and
  adds `?id=` to the canonical link, the hreflang alternates and `og:url`. A visit without an
  id is redirected to the index after mount: the sitemap lists the shell, so the route stays.
- Data pages read the cv document in the browser. `src/lib/cv.ts` is the one fetch, through
  govue's `createClient`, to the same-origin `/api/cv/{lang}`. `CvBoundary.vue` renders the
  loading state, the neutral placeholder for a 503 or a network failure, or the data.
  `SkillsView.vue` reuses both. The prerender never fetches.
- `SkillsView.vue` shows the skills grouped by category, the level in words, and the tools by
  group. A skill's evidence links to the project page it names and names the certificate it
  points to, with its issuer and an expired mark when `valid_until` (`YYYY-MM`) lies before
  the current month. The API serves project and certificate evidence only and drops every
  other type, so the page never meets an `experience` reference. A certificate the document
  does not list is left out.
- `ContactView.vue` is govue's `GovueContactForm` and nothing else: no proof of work, form or
  mail code lives here. The client is `createClient({ credentials: 'omit' })`, so the browser
  sends no cookie to the API and none comes back. The form requires the consent box
  (`requireConsent`) and links the privacy page. The proof of work runs in govue's own Web
  Worker, served from the own origin. The page requests only `/api/v1/contact/challenge` and
  `/api/v1/contact`. The consent text and the page copy in `copy.ts` are drafts until the owner
  reviews them. `createSiteI18n` sets govue's formal register, so German says "Sie" like the
  site's own texts.
- `ImprintView.vue` and `PrivacyView.vue` are shells around govue's `GovueLegalPage`. The text
  sits per language in `src/legal/` (`ImprintTextDe.vue`, `ImprintTextEn.vue`,
  `PrivacyTextDe.vue`, `PrivacyTextEn.vue`). The operator comes from the server through a meta
  tag, read in `src/legal/operator.ts` and provided in `main.ts`. Prerender has none. See below.
- `scripts/prerender.ts` is the static site generation step of `task prerender`. It writes
  every page under `/en/` and `/de/`, a build time `sitemap.xml`, and ends with
  `govue-check-legal`.

## The legal texts follow ostendorf.tech

The imprint and privacy texts in `src/legal` follow the ostendorf.tech texts in structure and
wording, and differ where this site does something else. Read the source in ostendorf.tech
(`web/src/views/ImprintView.vue` and `PrivacyView.vue`) and the aligned texts of
more.ostendorf.link before a change. Keep their sections and phrases wherever the site behaves
the same.

- Dropped, because the site has none: the contact file, the WhatsApp, Instagram and Facebook
  sections, the terms and the dispute resolution section.
- Rewritten: the contact form section. The site has the form, so the text is its own and not
  ostendorf.tech's. It follows `docs/analytics.md`, section "The contact form", and is a draft
  until the owner reviews it. It never says "proof of work": the text says computing task.
- Rewritten: the cookie section. This site sets no cookie, not even for the language, which
  comes from the address. The local storage section names `govue-theme`. A test keeps
  `storage.themeKey` equal to govue's `THEME_STORAGE_KEY`.
- Rewritten: the log, rate limit and Umami sections follow `docs/analytics.md` and the code. The
  frontend counts a page view also when it answers 304. The API counts nothing. It limits the
  contact routes only, in memory, and leaves `/api/cv/*` unlimited. The privacy text says so.
- Conditional: the paragraphs on the content from `cvd`. They hold only while the API is
  configured with `CVD_URL`. The owner decides whether they become a plain fact.
- Not stated, because unverified: the addresses and policy links of GitHub, LinkedIn and
  Stackmeister.
- The retention periods (30 days for logs, 14 months for Umami, up to 15 days in backups), the
  own hardware in Germany, the TLS at the ingress, the ingress log fields and the legal basis
  equal ostendorf.tech. The code and the chart set none of them. They are the owner's promise
  about the cluster and the Umami instance.

Change the texts in the same pull request as any feature that changes what is collected, and
check each statement against the code, not against the source text. `LegalViews.test.ts` pins
the sections, the dropped ones, the log fields and the retention figures. The owner reviews
every text. They are not legal advice. `task prerender` ends with `govue-check-legal`.

## Theme

- `src/theme/ostendorf-dev.css` fills govue's design token contract. It is generated by
  govue's theme generator from the two seed colours in `src/theme/seeds.json`.
- `src/theme/contrast.test.ts` checks it against WCAG 2.2 AA.
- To change the palette, edit the seeds and regenerate. Never edit the CSS by hand.
- Light and dark both ship. Any new colour comes from the tokens.

## Sibling sites

- ostendorf.dev carries no link to simon-ostendorf.de or ostendorf.tech in its navigation or
  footer.
- `docs/concepts/ostendorf-dev.md` settles the boundary: simon-ostendorf.de is the neutral hub
  with the outbound links, and each of the other two carries its deep content only.
- `AppFooter.vue`'s own comment points back here.

## Checks

- `task web:lint`, `task web:format`, `task web:types` and `task web:test` run each check.
- `task web:build` and `task prerender` write `cmd/frontend/dist`. Both run once per Task
  invocation, whoever depends on them.
