// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import type { Project } from '../shared/cv'
import {
  activeFilterCount,
  computeFacets,
  defaultProjectQuery,
  filterProjects,
  formatReleaseDate,
  keepOrder,
  parseProjectQuery,
  serializeProjectQuery,
  sortProjects,
  toggleValue,
  visibleTechnologies,
} from '../shared/projects'

const sample: Project[] = [
  {
    id: 'alpha',
    name: 'Alpha',
    summary: 'Kubernetes operator in Go',
    audience: 'Cluster operators',
    category: { id: 'tools', name: 'Tools' },
    technologies: ['Go', 'Kubernetes'],
    license: 'Apache-2.0',
    license_kind: 'open_source',
    state: 'active',
    links: [{ type: 'repository', url: 'https://github.com/example/alpha' }],
    latest_release: { tag: 'v1.2.0', published_at: '2026-06-01T10:00:00Z' },
  },
  {
    id: 'beta',
    name: 'Beta',
    summary: 'Web app built with Nuxt and Go',
    audience: 'Small teams',
    category: { id: 'apps', name: 'Apps' },
    technologies: ['Go', 'TypeScript', 'Vue'],
    license: 'Elastic-2.0',
    license_kind: 'source_available',
    state: 'in_development',
    links: [{ type: 'repository', url: 'https://github.com/example/beta' }],
    latest_release: { tag: 'v2.0.0', published_at: '2026-12-15T10:00:00Z' },
  },
  {
    id: 'gamma',
    name: 'Gamma',
    summary: 'Automation helper scripts',
    audience: 'Developers',
    category: { id: 'automation', name: 'Automation' },
    technologies: ['Python'],
    license: 'MIT',
    license_kind: 'open_source',
    state: 'active',
    links: [{ type: 'repository', url: 'https://github.com/example/gamma' }],
    latest_release: null,
  },
  {
    id: 'delta',
    name: 'Delta',
    summary: 'Draft library without release',
    audience: 'Library authors',
    category: { id: 'libraries', name: 'Libraries' },
    technologies: ['TypeScript'],
    license: 'Apache-2.0',
    license_kind: 'open_source',
    state: 'in_development',
    links: [{ type: 'repository', url: 'https://github.com/example/delta' }],
    latest_release: null,
  },
]

describe('search and filtering', () => {
  it('searches across name, summary, category and technologies case-insensitively', () => {
    expect(filterProjects(sample, { ...defaultProjectQuery(), q: 'BETA' }).map((p) => p.id)).toEqual(['beta'])
    expect(filterProjects(sample, { ...defaultProjectQuery(), q: 'operator' }).map((p) => p.id)).toEqual(['alpha'])
    expect(filterProjects(sample, { ...defaultProjectQuery(), q: 'automation' }).map((p) => p.id)).toEqual(['gamma'])
    expect(filterProjects(sample, { ...defaultProjectQuery(), q: 'typescript' }).map((p) => p.id)).toEqual([
      'beta',
      'delta',
    ])
  })

  it('widens within one group (OR) and narrows across groups (AND)', () => {
    const orCategories = filterProjects(sample, {
      ...defaultProjectQuery(),
      category: ['tools', 'apps'],
    })
    expect(orCategories.map((p) => p.id)).toEqual(['alpha', 'beta'])

    const andLicense = filterProjects(sample, {
      ...defaultProjectQuery(),
      category: ['tools', 'apps'],
      license: ['open_source'],
    })
    expect(andLicense.map((p) => p.id)).toEqual(['alpha'])

    const orTechAndStatus = filterProjects(sample, {
      ...defaultProjectQuery(),
      technology: ['Go', 'Python'],
      status: ['active'],
    })
    expect(orTechAndStatus.map((p) => p.id)).toEqual(['alpha', 'gamma'])
  })

  it('computes dynamic facet counts against search and other groups and keeps selected zero-count options', () => {
    const query = {
      ...defaultProjectQuery(),
      status: ['active'],
      license: ['source_available'],
    }
    const facets = computeFacets(sample, query, 'en-US')
    // Active + source_available matches 0 items, so status 'active' gets count 0 (against license=source_available)
    // and stays visible; 'in_development' gets count 1 (beta).
    expect(facets.status).toEqual([
      { value: 'active', label: 'active', count: 0 },
      { value: 'in_development', label: 'in_development', count: 1 },
    ])
    // License counts are evaluated against status=active (alpha & gamma -> open_source=2, source_available=0).
    expect(facets.license).toEqual([
      { value: 'open_source', label: 'open_source', count: 2 },
      { value: 'source_available', label: 'source_available', count: 0 },
    ])
    expect(activeFilterCount(query)).toBe(2)
  })

  it('orders the values of a group, by frequency for the technologies and by name for the categories', () => {
    const facets = computeFacets(sample, defaultProjectQuery(), 'en-US')
    expect(facets.technology.map((t) => [t.value, t.count])).toEqual([
      ['Go', 2],
      ['TypeScript', 2],
      ['Kubernetes', 1],
      ['Python', 1],
      ['Vue', 1],
    ])
    expect(facets.category.map((c) => c.label)).toEqual(['Apps', 'Automation', 'Libraries', 'Tools'])
  })

  it('keeps the rank of a technology when fresh data changes its frequency', () => {
    const fresh = sample.map((p) => ({ ...p, technologies: [...p.technologies, 'Vue'] }))
    const { technology } = computeFacets(fresh, defaultProjectQuery(), 'en-US', sample)
    expect(technology.map((t) => t.value)).toEqual(['Go', 'TypeScript', 'Kubernetes', 'Python', 'Vue'])
  })

  it('limits the technologies to 8 and keeps a selected one', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      value: `Tech-${String(i).padStart(2, '0')}`,
      label: `Tech-${String(i).padStart(2, '0')}`,
      count: 12 - i,
    }))
    const collapsed = visibleTechnologies(many, ['Tech-11'], false, 8)
    expect(collapsed.shown).toHaveLength(9)
    expect(collapsed.shown.map((t) => t.value)).toContain('Tech-11')
    expect(collapsed.hiddenCount).toBe(3)

    const expanded = visibleTechnologies(many, ['Tech-11'], true, 8)
    expect(expanded.shown).toHaveLength(12)
    expect(expanded.hiddenCount).toBe(0)
  })
})

describe('sorting and stability', () => {
  it('sorts by latest release date descending with unreleased projects last by name', () => {
    expect(sortProjects(sample, 'release', 'en-US').map((p) => p.id)).toEqual(['beta', 'alpha', 'delta', 'gamma'])
  })

  it('sorts by name using locale rules', () => {
    const named = ['Zebra', 'beta', 'Äpfel', 'Alpha'].map((name) => ({ ...sample[0]!, id: name, name }))
    expect(sortProjects(named, 'name', 'de-DE').map((p) => p.name)).toEqual(['Alpha', 'Äpfel', 'beta', 'Zebra'])
    expect(sortProjects(sample, 'name', 'en-US').map((p) => p.id)).toEqual(['alpha', 'beta', 'delta', 'gamma'])
  })

  it('keeps the order on screen and puts new projects last', () => {
    expect(keepOrder(sample, ['gamma', 'alpha', 'beta'], (p) => p.id).map((p) => p.id)).toEqual(['gamma', 'alpha', 'beta', 'delta'])
  })
})

describe('URL query reading and writing', () => {
  it('omits defaults when serializing and repeats multi-value keys', () => {
    expect(serializeProjectQuery(defaultProjectQuery())).toEqual({})
    expect(
      serializeProjectQuery({
        q: ' go ',
        status: ['active'],
        category: [],
        technology: ['Go', 'Vue'],
        license: ['open_source'],
        sort: 'name',
      }),
    ).toEqual({
      q: 'go',
      status: ['active'],
      technology: ['Go', 'Vue'],
      license: ['open_source'],
      sort: 'name',
    })
  })

  it('parses known values, deduplicates and ignores unknown keys or values', () => {
    const parsed = parseProjectQuery(
      {
        q: '  nuxt  ',
        status: ['active', 'unknown_state', 'active'],
        category: 'tools',
        technology: ['Go', 'COBOL', 'Vue'],
        license: ['source_available', 'proprietary'],
        sort: 'bogus',
        unrelated: 'value',
      },
      sample,
    )
    expect(parsed).toEqual({
      q: 'nuxt',
      status: ['active'],
      category: ['tools'],
      technology: ['Go', 'Vue'],
      license: ['source_available'],
      sort: 'release',
    })
  })

  it('toggles values cleanly and formats UTC release dates', () => {
    expect(toggleValue(['Go'], 'Vue')).toEqual(['Go', 'Vue'])
    expect(toggleValue(['Go', 'Vue'], 'Go')).toEqual(['Vue'])
    expect(formatReleaseDate('2026-12-28T23:00:00Z', 'en-US')).toBe('Dec 28, 2026')
    expect(formatReleaseDate(null, 'en-US')).toBeNull()
  })
})
