import { describe, expect, it } from 'vitest'

import { SUPPORTED_LOCALES } from './language'
import { routeTable } from './routeTable'
import {
  canonical,
  descriptions,
  fullTitle,
  headLinks,
  isIndexable,
  NOT_FOUND,
  ogLocale,
  pageMeta,
  pageUrls,
  path,
  projectMeta,
  titles,
} from './seo'

// titles and descriptions are kept separate from routes.json
// deliberately (see seo.ts), which only stays safe as long as this test
// fails the moment the two lists disagree: a route with no entry, or an
// entry for a name that is not a real route, in any language.

describe.each(SUPPORTED_LOCALES)('titles in %s', (locale) => {
  const wantNames = new Set([...routeTable.map((entry) => entry.name), NOT_FOUND])

  it.each(routeTable)('has a title for routes.json entry $name', (entry) => {
    expect(titles[locale][entry.name]).toBeTruthy()
  })

  it('has a title for the 404 page', () => {
    expect(titles[locale][NOT_FOUND]).toBeTruthy()
  })

  it('has no title for a name that is not a real route', () => {
    for (const name of Object.keys(titles[locale])) {
      expect(wantNames.has(name), `titles names "${name}", which is not a real route`).toBe(true)
    }
  })

  it('carries exactly one title per real route plus the 404 page', () => {
    expect(Object.keys(titles[locale])).toHaveLength(wantNames.size)
  })
})

describe.each(SUPPORTED_LOCALES)('descriptions in %s', (locale) => {
  const wantNames = new Set([...routeTable.map((entry) => entry.name), NOT_FOUND])

  it.each(routeTable)('has a description for routes.json entry $name', (entry) => {
    expect(descriptions[locale][entry.name]).toBeTruthy()
  })

  it('has a description for the 404 page', () => {
    expect(descriptions[locale][NOT_FOUND]).toBeTruthy()
  })

  it('has no description for a name that is not a real route', () => {
    for (const name of Object.keys(descriptions[locale])) {
      expect(wantNames.has(name), `descriptions names "${name}", which is not a real route`).toBe(
        true,
      )
    }
  })

  it('carries exactly one description per real route plus the 404 page', () => {
    expect(Object.keys(descriptions[locale])).toHaveLength(wantNames.size)
  })
})

describe('path and canonical', () => {
  it.each(SUPPORTED_LOCALES)(
    'resolves the home page under /%s/ with a trailing slash',
    (locale) => {
      expect(path(locale, 'home')).toBe(`/${locale}/`)
    },
  )

  it.each(SUPPORTED_LOCALES)('resolves the legal pages under /%s/ without one', (locale) => {
    expect(path(locale, 'imprint')).toBe(`/${locale}/imprint`)
    expect(path(locale, 'privacy')).toBe(`/${locale}/privacy`)
  })

  it.each(routeTable)('builds a canonical URL for routes.json entry $name', (entry) => {
    expect(canonical('en', entry.name)).toBe(`https://ostendorf.dev${path('en', entry.name)}`)
  })

  it.each(SUPPORTED_LOCALES)('resolves the project pages under /%s/ without a slash', (locale) => {
    expect(path(locale, 'projects')).toBe(`/${locale}/projects`)
    expect(path(locale, 'project')).toBe(`/${locale}/project`)
  })

  it('resolves the 404 page to the language home', () => {
    expect(path('de', NOT_FOUND)).toBe('/de/')
  })
})

describe('headLinks', () => {
  it('writes a canonical and an alternate per language for an indexable page', () => {
    const links = headLinks('en', 'imprint')
    expect(links).toContain('rel="canonical" href="https://ostendorf.dev/en/imprint"')
    expect(links).toContain('hreflang="de" href="https://ostendorf.dev/de/imprint"')
    expect(links).toContain('hreflang="en" href="https://ostendorf.dev/en/imprint"')
  })

  it.each(['en', 'de'] as const)('names the URLs headLinks writes, in %s', (locale) => {
    const urls = pageUrls(locale, 'project')
    const links = headLinks(locale, 'project')

    expect(links).toContain(`rel="canonical" href="${urls.canonical}"`)
    expect(Object.keys(urls.alternates).sort()).toEqual(['de', 'en', 'x-default'])
    for (const [code, href] of Object.entries(urls.alternates)) {
      expect(links).toContain(`hreflang="${code}" href="${href}"`)
    }
    expect(urls.ogUrl).toBe(urls.canonical)
  })

  it('adds the query to every URL', () => {
    const urls = pageUrls('de', 'project', '?id=cv')

    expect(urls.canonical).toBe('https://ostendorf.dev/de/project?id=cv')
    expect(urls.ogUrl).toBe('https://ostendorf.dev/de/project?id=cv')
    expect(Object.values(urls.alternates).every((href) => href.endsWith('/project?id=cv'))).toBe(
      true,
    )
  })

  it('writes nothing for the 404 page', () => {
    expect(headLinks('en', NOT_FOUND)).toBe('')
    expect(isIndexable(NOT_FOUND)).toBe(false)
  })
})

describe('page meta', () => {
  it('maps the language to an Open Graph locale', () => {
    expect(ogLocale('de')).toBe('de_DE')
    expect(ogLocale('en')).toBe('en_US')
  })

  it('gives a project its name and its own description', () => {
    expect(projectMeta('en', 'cv', ' The cv service. ')).toEqual({
      title: 'cv',
      description: 'The cv service.',
    })
  })

  it('gives a project without a description the generic one of the language', () => {
    expect(projectMeta('de', 'cv', '  ').description).toBe(descriptions.de.project)
  })

  it('cuts a long project description at a word boundary', () => {
    const long = 'word '.repeat(60)
    const { description } = projectMeta('en', 'cv', long)
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description.endsWith('word…')).toBe(true)
  })

  it('names the site in every title but the home title', () => {
    expect(fullTitle('home', pageMeta('en', 'home'))).toBe('Simon Ostendorf')
    expect(fullTitle('imprint', pageMeta('de', 'imprint'))).toBe('Impressum – Simon Ostendorf')
  })
})
