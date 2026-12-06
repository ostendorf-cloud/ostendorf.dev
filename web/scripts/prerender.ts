/**
 * Renders every route in every language to static HTML, so a crawler and a
 * browser's first paint both get real markup instead of an empty <div
 * id="app">. Run through "task prerender", after "task web:build" has
 * written the SPA bundle and its manifest into cmd/frontend/dist.
 *
 * The pages, the 404 page per language and sitemap.xml are written into
 * that same directory, the layout govue's frontend server reads: Vite's
 * dist with the prerender written into it. cmd/frontend embeds it. The SPA
 * bundle this same page loads then hydrates over the server-rendered markup
 * rather than replacing it, through createSSRApp on both sides.
 *
 * The head carries no favicon link, no theme-color tag and no theme boot
 * script: govue's frontend server injects all three at startup and refuses
 * a page that carries one of them already.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'
import { sitemapXml, useTheme } from '@ostendorf-cloud/govue'

import App from '../src/App.vue'
import { createSiteI18n, SUPPORTED_LOCALES, type Locale } from '../src/lib/language'
import { OPERATOR_META_NAME, OPERATOR_PLACEHOLDER } from '../src/legal/operator'
import { siteRouteDefs } from '../src/lib/legal'
import { routeTable } from '../src/lib/routeTable'
import {
  fullTitle,
  headLinks,
  isIndexable,
  NOT_FOUND,
  ogLocale,
  pageMeta,
  path,
  SITE_URL,
  type PageRoute,
} from '../src/lib/seo'
import { THEME_NAME } from '../src/lib/theme'
import { createAppRouter, NOT_FOUND_ROUTE_NAME } from '../src/router'

const here = dirname(fileURLToPath(import.meta.url))
// Vite's build and the prerender share one directory, govue's frontend
// build layout.
const distDir = join(here, '../../cmd/frontend/dist')

// The same call main.ts makes, before anything is rendered: see that
// file for why. There is no document here, so the attribute writing
// half of useTheme does nothing; renderDocument below writes
// data-theme itself.
useTheme({ theme: THEME_NAME })

interface Page {
  routerName: string
  seoRoute: PageRoute
  /** The file, relative to one language's own directory. */
  file: string
}

/** loadPages turns the shared route table into this script's own page
 *  list, pairing each entry's name with the router route and the SEO
 *  route it names (the same string serves both), plus the one page the
 *  table itself does not carry: the 404 page, which answers no route and
 *  so is not part of the sitemap either. govue's frontend server serves it
 *  as <code>/404.html for every unknown path. */
function loadPages(): Page[] {
  const pages: Page[] = routeTable.map((entry) => ({
    routerName: entry.name,
    seoRoute: entry.name,
    file: entry.file,
  }))
  pages.push({ routerName: NOT_FOUND_ROUTE_NAME, seoRoute: NOT_FOUND, file: '404.html' })
  return pages
}

interface ManifestEntry {
  file: string
  css?: string[]
}

interface Assets {
  script: string
  styles: string[]
}

/** stylesheets is every stylesheet the build wrote, whatever shape the
 *  manifest records it in: as a chunk's own "css" list, or as a
 *  standalone entry when the build does not split CSS at all.
 *
 *  All of them, not the entry's alone. A prerendered page is served as
 *  static HTML and the module graph that would pull a route chunk's own
 *  stylesheet in runs after first paint, or never at all for a visitor
 *  with no JavaScript. Linking only the entry's CSS meant a view with a
 *  <style> block of its own painted unstyled until then; linking all of
 *  them is correct for any view added later and for either setting of
 *  build.cssCodeSplit, rather than only for the one this repository
 *  happens to use. */
function stylesheets(manifest: Record<string, ManifestEntry>): string[] {
  const entry = manifest['index.html']
  const found = new Set<string>(entry?.css ?? [])
  for (const record of Object.values(manifest)) {
    for (const file of record.css ?? []) {
      found.add(file)
    }
    if (record.file.endsWith('.css')) {
      found.add(record.file)
    }
  }
  if (found.size === 0) {
    throw new Error('prerender: the vite manifest records no stylesheet, run task web:build first')
  }
  return [...found]
}

async function loadManifest(): Promise<Assets> {
  const raw = await readFile(join(distDir, '.vite/manifest.json'), 'utf-8')
  const manifest = JSON.parse(raw) as Record<string, ManifestEntry>
  // The manifest keys its one HTML entry by the input file vite built,
  // index.html, not by the script tag inside it: that script's own
  // bundle is this entry's "file".
  const entry = manifest['index.html']
  if (!entry) {
    throw new Error('prerender: no index.html entry in the vite manifest, run task web:build first')
  }
  return { script: entry.file, styles: stylesheets(manifest) }
}

/** renderBody server-renders the app at routerName in locale, with a fresh
 *  router and language layer per page: nothing from one page's render may
 *  leak into the next. */
async function renderBody(locale: Locale, routerName: string): Promise<string> {
  const router = createAppRouter(createMemoryHistory())

  const app = createSSRApp(App)
  app.use(createSiteI18n(locale))
  app.use(router)

  await router.push({ name: routerName, params: { locale } })
  await router.isReady()

  return renderToString(app)
}

function renderHead(locale: Locale, route: PageRoute, assets: Assets): string {
  const meta = pageMeta(locale, route)
  const title = fullTitle(route, meta)
  const url = SITE_URL + path(locale, route)

  const indexable = isIndexable(route)
  // The 404 page gets no canonical, no hreflang set and no og:url: see
  // isIndexable. For every other page govue writes the canonical link and
  // the alternates, so the head cannot disagree with the sitemap.
  const links = indexable
    ? headLinks(locale, route)
        .split('\n')
        .map((line) => line.trim())
        .join('\n    ')
    : ''
  const ogUrl = indexable ? `<meta property="og:url" content="${url}">\n    ` : ''
  const styleLinks = assets.styles
    .map((href) => `<link rel="stylesheet" href="/${href}">`)
    .join('\n    ')

  return `<meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}">
    <meta name="robots" content="${indexable ? 'index, follow' : 'noindex'}">
    <meta name="${OPERATOR_META_NAME}" content="${OPERATOR_PLACEHOLDER}">
    ${links}${indexable ? '\n    ' : ''}<meta property="og:type" content="website">
    <meta property="og:locale" content="${ogLocale(locale)}">
    <meta property="og:site_name" content="Simon Ostendorf">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(meta.description)}">
    ${ogUrl}${styleLinks}
    <script type="module" src="/${assets.script}" defer></script>`
}

/** renderDocument wraps one rendered page. data-theme is the one
 *  attribute govue's stylesheets switch the palette on, written here
 *  rather than left to useTheme so the very first paint of a prerendered
 *  page already carries it. There is no data-mode attribute: this site's
 *  mode stays at useTheme's own "system" default until a visitor's own
 *  choice through the header's theme switch overrides it, and an absent
 *  data-mode is exactly how useTheme spells "follow the operating
 *  system" (see useTheme's own apply()), so pinning one here would be
 *  wrong for a visitor whose system disagrees with it. govue's theme boot
 *  script, which its frontend server injects into the head, applies a
 *  stored choice before the first paint. */
function renderDocument(head: string, body: string, locale: Locale): string {
  return `<!doctype html>
<html lang="${locale}" data-theme="${THEME_NAME}">
  <head>
    ${head}
  </head>
  <body>
    <div id="app">${body}</div>
  </body>
</html>
`
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function main(): Promise<void> {
  const assets = await loadManifest()
  const pages = loadPages()

  for (const locale of SUPPORTED_LOCALES) {
    for (const page of pages) {
      const body = await renderBody(locale, page.routerName)
      const head = renderHead(locale, page.seoRoute, assets)
      const html = renderDocument(head, body, locale)

      const target = join(distDir, locale, page.file)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, html, 'utf-8')
      console.log(`wrote ${target}`)
    }
  }

  // govue's sitemap of the public routes, next to the language
  // directories. govue-check-legal reads it, and govue's frontend server
  // serves it as built, registers one page per loc and writes robots.txt
  // from its origin. The origin is SITE_URL at build time (VITE_SITE_URL),
  // so the image carries one production origin.
  const sitemap = join(distDir, 'sitemap.xml')
  await writeFile(sitemap, sitemapXml(siteRouteDefs, SITE_URL), 'utf-8')
  console.log(`wrote ${sitemap}`)
}

main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
