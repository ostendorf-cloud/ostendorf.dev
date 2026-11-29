import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  cvDocument,
  jsonResponse,
  requestedUrl,
  stubFetch,
  unavailableResponse,
} from './cv.fixture'
import { fetchCv, languageShares, projectName, releaseDate, repositoryUrl, safeUrl } from './cv'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchCv', () => {
  it('asks the same origin API for the document of the language, and nothing else', async () => {
    const fake = stubFetch(() => jsonResponse(cvDocument('de')))

    const doc = await fetchCv('de')

    expect(doc?.language).toBe('de')
    expect(fake).toHaveBeenCalledTimes(1)
    const url = requestedUrl(fake)
    expect(url.origin).toBe(window.location.origin)
    expect(url.pathname).toBe('/api/cv/de')
    expect(fake.mock.calls[0][1]?.credentials).toBe('same-origin')
  })

  it('answers null for a 503 with a Retry-After', async () => {
    stubFetch(unavailableResponse)
    expect(await fetchCv('en')).toBeNull()
  })

  it('answers null for the 503 of a site with no cvd', async () => {
    stubFetch(() => jsonResponse({ error: { code: 'not_configured', message: 'no' } }, 503))
    expect(await fetchCv('en')).toBeNull()
  })

  it('answers null for a network failure', async () => {
    const fake = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    vi.stubGlobal('fetch', fake)
    expect(await fetchCv('en')).toBeNull()
  })

  it('answers null for a document of another schema or shape', async () => {
    stubFetch(() => jsonResponse({ ...cvDocument(), schema_version: 2 }))
    expect(await fetchCv('en')).toBeNull()

    stubFetch(() => jsonResponse({ schema_version: 1, projects: null }))
    expect(await fetchCv('en')).toBeNull()

    stubFetch(() => new Response('<html>gateway</html>', { status: 200 }))
    expect(await fetchCv('en')).toBeNull()
  })
})

describe('project helpers', () => {
  const [full, bare] = cvDocument().projects

  it('names a project by its repository, or by its id without one', () => {
    expect(projectName(full)).toBe('cv')
    expect(projectName({ ...bare, github_repo: '' })).toBe('bare')
  })

  it('turns language bytes into whole percentages and keeps the order', () => {
    expect(languageShares(full)).toEqual([
      { name: 'Go', percent: 75 },
      { name: 'Shell', percent: 25 },
      { name: 'Makefile', percent: 0 },
    ])
  })

  it('has no shares without language data or with empty ones', () => {
    expect(languageShares(bare)).toEqual([])
    expect(languageShares({ ...bare, languages: [{ name: 'Go', bytes: 0 }] })).toEqual([])
  })

  it('accepts only https urls', () => {
    expect(safeUrl('https://github.com/a/b')).toBe('https://github.com/a/b')
    expect(safeUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeUrl('http://github.com/a/b')).toBeUndefined()
    expect(safeUrl(null)).toBeUndefined()
  })

  it('links the repository on GitHub', () => {
    expect(repositoryUrl(full)).toBe('https://github.com/ostendorf-cloud/cv')
    expect(repositoryUrl({ ...full, github_repo: '' })).toBeUndefined()
  })

  it('formats a release date in the page language and drops a bad one', () => {
    expect(releaseDate('2026-11-12T10:00:00Z', 'en')).toBe('Nov 12, 2026')
    expect(releaseDate('2026-11-12T10:00:00Z', 'de')).toBe('12.11.2026')
    expect(releaseDate('not a date', 'en')).toBeUndefined()
    expect(releaseDate(null, 'en')).toBeUndefined()
  })
})
