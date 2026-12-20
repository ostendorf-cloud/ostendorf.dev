// SPDX-License-Identifier: Apache-2.0

import { defaultLocale, locales, pageUrl, type Settings } from './settings'

/** The name of the site and of the person it is about. */
export const siteName = 'Simon Ostendorf'

// The head of a page and the two files for search engines. Pure functions, so tests can read them.

export interface HeadInput {
  settings: Settings
  locale: string
  /** The path of the page below its locale, for example `/contact`. Empty for the home page. */
  path?: string
  title: string
  description: string
  /** The absolute address of the picture for link previews, with its size. */
  image?: { url: string; width: number; height: number; alt: string }
}

// The language of a locale in the form of Open Graph: en_US.
const ogLocale = (locale: string) => locale.replace('-', '_')

type LinkTag = { rel: 'canonical'; href: string } | { rel: 'alternate'; hreflang: string; href: string }

export function buildHead(input: HeadInput) {
  const { settings, locale, title, description, image, path = '' } = input
  const canonical = pageUrl(settings, locale, path)
  const meta = [
    { name: 'description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: siteName },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: canonical },
    { property: 'og:locale', content: ogLocale(locale) },
    ...locales
      .filter((other) => other !== locale)
      .map((other) => ({ property: 'og:locale:alternate', content: ogLocale(other) })),
    { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
  ]
  if (image) {
    meta.push(
      { property: 'og:image', content: image.url },
      { property: 'og:image:width', content: String(image.width) },
      { property: 'og:image:height', content: String(image.height) },
      { property: 'og:image:alt', content: image.alt },
      { name: 'twitter:image', content: image.url },
    )
  }
  const link: LinkTag[] = [
    { rel: 'canonical', href: canonical },
    ...locales.map((other) => ({
      rel: 'alternate' as const,
      hreflang: other,
      href: pageUrl(settings, other, path),
    })),
    { rel: 'alternate', hreflang: 'x-default', href: pageUrl(settings, defaultLocale, path) },
  ]
  // The data names the site and the person: it belongs to the home page only.
  const script = path === '' ? [{ type: 'application/ld+json' as const, innerHTML: structuredData(input) }] : []
  return { htmlAttrs: { lang: locale }, title, meta, link, script }
}

// A `<` in a string of the data would end the script element, so it is written as an escape.
const lessThan = '\\' + 'u003c'

/**
 * The structured data of the page for search engines: the site and the person it is about. It
 * holds only what the page says and what is true: the name, the description, the address, the
 * language and the picture. There is no organization and no rating, because there is none to name.
 * The data block is no script: the content security policy does not apply to it.
 */
export function structuredData(input: HeadInput): string {
  const { settings, locale, description, image } = input
  const page = pageUrl(settings, locale)
  const graph = [
    {
      '@type': 'WebSite',
      // One entity for each language: the address and the language differ, so the identifier does too.
      '@id': `${page}#website`,
      name: siteName,
      url: page,
      inLanguage: locale,
    },
    {
      '@type': 'Person',
      '@id': `${page}#person`,
      name: siteName,
      description,
      url: page,
      ...(image ? { image: image.url } : {}),
    },
  ]
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', lessThan)
}

// robots.txt exists at the root of a host only. It allows everything and names the sitemap of the
// page.
export function robotsTxt(settings: Settings): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${settings.siteUrl}/sitemap.xml\n`
}

/** The pages below each locale that the sitemap lists. The home page has the empty path. */
export const sitemapPaths = ['', '/contact'] as const

export function sitemapXml(settings: Settings): string {
  const entries = sitemapPaths
    .flatMap((path) => {
      const alternates = [
        ...locales.map(
          (other) =>
            `    <xhtml:link rel="alternate" hreflang="${other}" href="${pageUrl(settings, other, path)}"/>`,
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${pageUrl(settings, defaultLocale, path)}"/>`,
      ].join('\n')
      return locales.map(
        (locale) => `  <url>\n    <loc>${pageUrl(settings, locale, path)}</loc>\n${alternates}\n  </url>`,
      )
    })
    .join('\n')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    `${entries}\n</urlset>\n`
  )
}
