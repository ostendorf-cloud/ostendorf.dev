import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  cvDocument,
  jsonResponse,
  requestedUrl,
  stubFetch,
  unavailableResponse,
} from './cv.fixture'
import {
  certificateEvidence,
  fetchCv,
  groupSkills,
  groupTools,
  hasFacts,
  isExpired,
  languageShares,
  projectEvidence,
  projectName,
  releaseDate,
  repositoryUrl,
  safeUrl,
  skillLevel,
  type CvDocument,
} from './cv'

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

    stubFetch(() => jsonResponse({ ...cvDocument(), certificates: null }))
    expect(await fetchCv('en')).toBeNull()

    const withoutCertificates: Partial<CvDocument> = cvDocument()
    delete withoutCertificates.certificates
    stubFetch(() => jsonResponse(withoutCertificates))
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

  it('has facts when any one of description, languages or release is there', () => {
    expect(hasFacts(bare)).toBe(false)
    expect(hasFacts({ ...bare, description: '  ' })).toBe(false)
    expect(hasFacts({ ...bare, languages: [], latest_release: undefined })).toBe(false)
    expect(hasFacts({ ...bare, languages: [{ name: 'Go', bytes: 0 }] })).toBe(false)
    expect(
      hasFacts({ ...bare, latest_release: { tag: '', name: null, url: null, published_at: null } }),
    ).toBe(false)

    expect(hasFacts({ ...bare, description: 'Text.' })).toBe(true)
    expect(hasFacts({ ...bare, languages: [{ name: 'Go', bytes: 1 }] })).toBe(true)
    expect(
      hasFacts({
        ...bare,
        latest_release: { tag: 'v1', name: null, url: null, published_at: null },
      }),
    ).toBe(true)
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

describe('skill helpers', () => {
  const document = cvDocument()
  const [bash, go, rust] = document.skills

  it('knows the four levels and nothing else', () => {
    expect(skillLevel('familiar')).toBe('familiar')
    expect(skillLevel('expert')).toBe('expert')
    expect(skillLevel('wizard')).toBeUndefined()
    expect(skillLevel('')).toBeUndefined()
  })

  it('groups by category in display order, highest level first, and drops an empty category', () => {
    expect(groupSkills(document).map((g) => [g.id, g.name, g.skills.map((s) => s.id)])).toEqual([
      ['programming', 'Programming', ['go', 'bash', 'rust']],
      ['platforms', 'Platforms', ['k8s', 'odd']],
      ['', undefined, ['lost']],
    ])
  })

  it('keeps the order of the document within one level', () => {
    const same = { ...document, skills: [rust, { ...rust, id: 'rust2' }] }
    expect(groupSkills(same)[0].skills.map((s) => s.id)).toEqual(['rust', 'rust2'])
  })

  it('has no group for a document with no skill', () => {
    expect(groupSkills({ ...document, skills: [] })).toEqual([])
  })

  it('names each evidence project once, with a page when the document lists it', () => {
    expect(projectEvidence(go, document)).toEqual([
      { id: 'cv', name: 'cv', hasPage: true },
      { id: 'ghost', name: 'ghost', hasPage: false },
    ])
  })

  it('has no project evidence for an empty list, for null or for other types only', () => {
    expect(projectEvidence(bash, document)).toEqual([])
    expect(projectEvidence(rust, document)).toEqual([])
    const other = { ...bash, evidence: [{ type: 'certificate', ref: 'c' }] }
    expect(projectEvidence(other, document)).toEqual([])
  })

  it('names each evidence certificate once, with its expired flag, and leaves out an unknown one', () => {
    const now = new Date('2026-11-29T09:00:00Z')
    expect(certificateEvidence(go, document, now)).toEqual([
      { id: 'cka', name: 'CKA', issuer: 'CNCF', expired: true },
      { id: 'tf', name: 'Terraform Associate', issuer: 'HashiCorp', expired: false },
      { id: 'aws', name: 'Solutions Architect', issuer: 'AWS', expired: false },
    ])
  })

  it('has no certificate evidence for an empty list, for null or for other types only', () => {
    expect(certificateEvidence(bash, document)).toEqual([])
    expect(certificateEvidence(rust, document)).toEqual([])
    const other = { ...bash, evidence: [{ type: 'project', ref: 'cv' }] }
    expect(certificateEvidence(other, document)).toEqual([])
  })

  it('has no certificate evidence for a document that lists no certificate', () => {
    expect(certificateEvidence(go, { ...document, certificates: [] })).toEqual([])
  })

  it('expires a certificate the month after valid_until, not in the month itself', () => {
    const now = new Date('2026-11-29T09:00:00Z')
    expect(isExpired('2026-10', now)).toBe(true)
    expect(isExpired('2026-11', now)).toBe(false)
    expect(isExpired('2026-12', now)).toBe(false)
    expect(isExpired('2025-12', now)).toBe(true)
    expect(isExpired('2027-01', now)).toBe(false)
  })

  it('does not expire a certificate with no valid_until or one that is no month', () => {
    const now = new Date('2026-11-29T09:00:00Z')
    expect(isExpired(null, now)).toBe(false)
    expect(isExpired('', now)).toBe(false)
    expect(isExpired('soon', now)).toBe(false)
    expect(isExpired('2020-13', now)).toBe(false)
  })

  it('groups tools in the order of cvd, then unknown groups, and drops an empty one', () => {
    expect(groupTools(document.tools).map((g) => [g.id, g.tools.map((t) => t.id)])).toEqual([
      ['workstation', ['mac']],
      ['command-line', ['tmux', 'nvim']],
      ['new-group', ['new']],
    ])
    expect(groupTools([])).toEqual([])
  })

  it('answers null for a document that lacks the skill lists', async () => {
    stubFetch(() => jsonResponse({ schema_version: 1, projects: [] }))
    expect(await fetchCv('en')).toBeNull()
  })
})
