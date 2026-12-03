import {
  DEFAULT_LOCALE as GOVUE_DEFAULT_LOCALE,
  hreflangLinks,
  localizedPath,
} from '@ostendorf-cloud/govue'

import { SUPPORTED_LOCALES, type Locale } from './language'
import { routeTable } from './routeTable'

/** The site's canonical origin. Overridable through VITE_SITE_URL for a
 *  staging build; the default matches the origin the frontend server
 *  reads from SITE_URL (internal/frontendconfig.DefaultSiteURL). */
export const SITE_URL = import.meta.env.VITE_SITE_URL ?? 'https://ostendorf.dev'

/** NOT_FOUND is the 404 page's own pseudo route: it answers no path of
 *  its own, so it is deliberately not part of internal/routes' table
 *  (see internal/routes/routes.go) and is added here, and in
 *  router/index.ts as NOT_FOUND_ROUTE_NAME, by hand instead of being
 *  derived from it. */
export const NOT_FOUND = 'notFound' as const

/** PageRoute is every route this milestone prerenders: every name
 *  routes.json carries, plus the 404 page. A plain string rather than a
 *  literal union: routes.json is read at build time, not known to the
 *  type checker, so the real safety net is seo.test.ts, which checks
 *  every name routeTable actually carries against titles and
 *  descriptions below, in both directions. */
export type PageRoute = string

/** slugs maps a route to its path segment, relative to one locale's own
 *  root, derived from routeTable so a page added there needs no edit
 *  here. The 404 page has no segment of its own, the same empty value
 *  the home page's own slug happens to share. */
const slugs: Record<string, string> = Object.fromEntries(
  routeTable.map((entry): [string, string] => [entry.name, entry.slug]),
)
slugs[NOT_FOUND] = ''

/** path is the absolute path of route in locale, starting with a slash.
 *  The home page ends in one, every other page does not: that is govue's
 *  legal path /<code>/<page>, exactly what the server registers. */
export function path(locale: Locale, route: PageRoute): string {
  return localizedPath(slugs[route] === '' ? '/' : `/${slugs[route]}`, locale)
}

/** canonical is the absolute URL of route in locale. */
export function canonical(locale: Locale, route: PageRoute): string {
  return SITE_URL + path(locale, route)
}

/** isIndexable is false for the 404 page only. It answers no path of its
 *  own, so a canonical link to the home page or an hreflang pair would
 *  tell a crawler the missing URL is a copy of the home page. */
export function isIndexable(route: PageRoute): boolean {
  return route !== NOT_FOUND
}

/** headLinks is the canonical link and the hreflang alternates of route in
 *  locale, as govue writes them, so the head cannot disagree with the
 *  sitemap govue-check-legal reads. Empty for the 404 page. */
export function headLinks(locale: Locale, route: PageRoute): string {
  if (!isIndexable(route)) {
    return ''
  }
  const source = slugs[route] === '' ? '/' : `/${slugs[route]}`
  return hreflangLinks({ source, locale, path: path(locale, route) }, SITE_URL)
}

/** pageUrls is the URL route names for itself in locale: the canonical link,
 *  the hreflang alternates by language code and og:url, the same values
 *  headLinks and the prerender write, plus search (a query string with its
 *  question mark, or empty) on each. The x-default alternate is govue's own
 *  default language, as hreflangLinks writes it. */
export function pageUrls(
  locale: Locale,
  route: PageRoute,
  search = '',
): { canonical: string; alternates: Record<string, string>; ogUrl: string } {
  const alternates: Record<string, string> = {}
  for (const code of SUPPORTED_LOCALES) {
    alternates[code] = canonical(code, route) + search
  }
  alternates['x-default'] = canonical(GOVUE_DEFAULT_LOCALE, route) + search
  const own = canonical(locale, route) + search
  return { canonical: own, alternates, ogUrl: own }
}

/** ogLocale is the Open Graph og:locale value for locale. */
export function ogLocale(locale: Locale): string {
  return locale === 'de' ? 'de_DE' : 'en_US'
}

export interface PageMeta {
  title: string
  description: string
}

/** titles and descriptions name each route's title and meta description
 *  per language. Kept separate from routes.json deliberately: routes.json
 *  is embedded into the Go binary via go:embed and read by Go code that
 *  has no use for page copy; coupling the Go-owned route table's schema to
 *  frontend-only text would leak a frontend concern into a shared,
 *  Go-consumed resource. Exported so seo.test.ts can check they cover
 *  exactly routeTable's names plus NOT_FOUND, in every language. */
export const titles: Record<Locale, Record<string, string>> = {
  en: {
    home: 'Simon Ostendorf',
    projects: 'Projects',
    project: 'Project',
    skills: 'Skills and tools',
    contact: 'Contact',
    imprint: 'Imprint',
    privacy: 'Privacy policy',
    notFound: 'Page not found',
  },
  de: {
    home: 'Simon Ostendorf',
    projects: 'Projekte',
    project: 'Projekt',
    skills: 'Fähigkeiten und Werkzeuge',
    contact: 'Kontakt',
    imprint: 'Impressum',
    privacy: 'Datenschutzerklärung',
    notFound: 'Seite nicht gefunden',
  },
}

export const descriptions: Record<Locale, Record<string, string>> = {
  en: {
    home: 'Simon Ostendorf — DevOps & Cloud Engineer. Projects, skills and contact.',
    projects: 'The projects of Simon Ostendorf, with their languages and latest releases.',
    project: 'A project of Simon Ostendorf, with its languages and latest release.',
    skills:
      'The skills and tools of Simon Ostendorf, with the level of each skill and the projects that show it.',
    contact: 'Write a message to Simon Ostendorf through the contact form.',
    imprint: 'Imprint and provider details of ostendorf.dev.',
    privacy: 'Privacy policy of ostendorf.dev.',
    notFound: 'The page you were looking for does not exist.',
  },
  de: {
    home: 'Simon Ostendorf — DevOps & Cloud Engineer. Projekte, Fähigkeiten und Kontakt.',
    projects: 'Die Projekte von Simon Ostendorf, mit Sprachen und letzten Releases.',
    project: 'Ein Projekt von Simon Ostendorf, mit Sprachen und letztem Release.',
    skills:
      'Die Fähigkeiten und Werkzeuge von Simon Ostendorf, mit dem Niveau jeder Fähigkeit und den Projekten, die sie belegen.',
    contact: 'Schreiben Sie Simon Ostendorf über das Kontaktformular eine Nachricht.',
    imprint: 'Impressum und Anbieterkennzeichnung von ostendorf.dev.',
    privacy: 'Datenschutzerklärung von ostendorf.dev.',
    notFound: 'Die gesuchte Seite existiert nicht.',
  },
}

/** pageMeta resolves the title and meta description of route in locale. */
export function pageMeta(locale: Locale, route: PageRoute): PageMeta {
  return { title: titles[locale][route], description: descriptions[locale][route] }
}

/** DESCRIPTION_MAX is the longest meta description a project page writes,
 *  the length search engines show before they cut. */
const DESCRIPTION_MAX = 160

/** projectMeta is the title and meta description of one project's own page:
 *  its name and its hand written description, cut at a word boundary. A
 *  project with no description gets the route's own generic one. The
 *  prerendered shell carries the generic pair, the browser swaps this one in
 *  once the project is loaded. */
export function projectMeta(locale: Locale, name: string, description: string): PageMeta {
  const text = description.trim()
  if (text === '') {
    return { title: name, description: descriptions[locale].project }
  }
  if (text.length <= DESCRIPTION_MAX) {
    return { title: name, description: text }
  }
  const cut = text.slice(0, DESCRIPTION_MAX - 1)
  const space = cut.lastIndexOf(' ')
  return { title: name, description: `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…` }
}

/** fullTitle is the browser tab title: the page's own title for the home
 *  page, and "<title> – Simon Ostendorf" for every other page, matching
 *  the predecessor site's own convention. */
export function fullTitle(route: PageRoute, meta: PageMeta): string {
  return route === 'home' ? meta.title : `${meta.title} – Simon Ostendorf`
}
