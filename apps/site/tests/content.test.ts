// SPDX-License-Identifier: Apache-2.0

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import deCv from '../data/cv/cv.de.json'
import enCv from '../data/cv/cv.en.json'
import deProjects from '../data/cv/projects.de.json'
import enProjects from '../data/cv/projects.en.json'
import {
  byId,
  isCvResponse,
  isProjectsResponse,
  linkTypes,
  newestFirst,
  projectLinks,
  type Cv,
  type ProjectsResponse,
} from '../shared/cv'
import { engagements, previews } from '../shared/layers'
import { locales } from '../shared/settings'
import { toolMarks } from '../shared/tool-marks'
import { resolveTools, stackLayers, tools } from '../shared/tools'

// The content of the site: the texts, the ids of what it shows, the generated CV data and the profile.
const site = new URL('..', import.meta.url).pathname
const localeDir = join(site, 'i18n/locales')
const messages = (locale: string) => JSON.parse(readFileSync(join(localeDir, `${locale}.json`), 'utf8'))
const copies: [string, Cv, ProjectsResponse][] = [
  ['de', deCv as Cv, deProjects as ProjectsResponse],
  ['en', enCv as Cv, enProjects as ProjectsResponse],
]
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })

describe('the message files', () => {
  it('have a file for every locale of the site', () => {
    const names = readdirSync(localeDir)
      .map((name) => name.replace(/\.json$/, ''))
      .sort()
    expect(names).toEqual([...locales].sort())
  })

  it('say open source only in the label of that license kind: windkraft is source available', () => {
    for (const locale of locales) {
      const all = messages(locale)
      expect(all.projects.licenseKinds.open_source).toBe('Open source')
      expect(all.projects.licenseKinds.source_available).not.toMatch(/open/i)
      delete all.projects.licenseKinds.open_source
      expect(JSON.stringify(all)).not.toMatch(/open[ -]source/i)
    }
  })

  it('do not offer work for hire', () => {
    for (const locale of locales) {
      expect(JSON.stringify(messages(locale))).not.toMatch(/freelanc|hire me|booking|buchen|€|Ingenieur/i)
    }
  })

  it('have the texts of the page for an unknown address', () => {
    expect(messages('en-US').error.title).toBe('Page not found')
    expect(messages('de-DE').error.title).toBe('Seite nicht gefunden')
  })

  it('have the copyright line with the year as a placeholder', () => {
    for (const locale of locales) {
      expect(messages(locale).footer.copyright).toBe('© {year} Simon Ostendorf')
    }
  })
})

describe.each(copies)('the generated CV data in %s', (_language, cv, projects) => {
  it('passes runtime validation and keeps only the reduced public fields', () => {
    expect(isCvResponse(cv)).toBe(true)
    expect(isProjectsResponse(projects)).toBe(true)
    expect(Object.keys(cv).sort()).toEqual(['education', 'engagements', 'experience', 'skills'])
    expect(Object.keys(projects).sort()).toEqual(['items', 'refreshed_at'])
    expect(JSON.stringify(cv)).not.toContain('"street"')
    expect(JSON.stringify(cv)).not.toContain('"email"')
  })

  it('has every entry that the home page references, while allowing new cv entries', () => {
    for (const id of engagements) expect(byId(cv.engagements, id), id).toBeDefined()
    for (const id of previews) expect(byId(projects.items, id), id).toBeDefined()
    for (const tool of tools) expect(byId(cv.skills, tool.skill), tool.skill).toBeDefined()
    expect(previews).toEqual(['windkraft', 'wishlist', 'solobill'])
  })

  it('has localized copy and both preview sizes in each theme', () => {
    for (const locale of locales) {
      expect(Object.keys(messages(locale).work.results)).toEqual(engagements)
      expect(Object.keys(messages(locale).products.items)).toEqual(previews)
      for (const id of previews) {
        expect(messages(locale).products.items[id].alt).toBeTruthy()
        for (const theme of ['light', 'dark']) {
          for (const size of [480, 960]) {
            const file = join(site, 'public/products', `${id}-${locale}-${theme}-${size}.webp`)
            expect(readFileSync(file).toString('ascii', 8, 12), file).toBe('WEBP')
          }
        }
      }
    }
  })

  it('has a name without a prefix for every shown project, and shows no archived one', () => {
    for (const id of previews) {
      const project = byId(projects.items, id)!
      expect(project.name, id).toBeTruthy()
      expect(project.name, id).not.toContain('/')
      expect(project.state, id).not.toBe('archived')
    }
  })

  // A type that the page does not know would disappear from it without notice.
  it('gives the projects only link types that are known and have a label', () => {
    const types = new Set(projects.items.flatMap((project) => project.links).map((link) => link.type))
    for (const type of types) {
      expect(linkTypes).toContain(type)
      for (const locale of locales) expect(messages(locale).work.links[type], `${locale} ${type}`).toBeTruthy()
    }
  })
})

describe('the project list', () => {
  it('has a label for every status and license kind in both languages', () => {
    for (const locale of locales) {
      const { states, licenseKinds } = messages(locale).projects
      for (const project of enProjects.items) {
        expect(states[project.state], `${locale} ${project.state}`).toBeTruthy()
        expect(licenseKinds[project.license_kind], `${locale} ${project.license_kind}`).toBeTruthy()
      }
    }
  })

  it('has the same filter values in both languages, so a change of language keeps the selection', () => {
    const values = ({ items }: ProjectsResponse) =>
      items.map((p) => [p.id, p.state, p.category.id, p.technologies, p.license_kind])
    expect(values(deProjects as ProjectsResponse)).toEqual(values(enProjects as ProjectsResponse))
  })
})

describe('the helpers of the CV feed', () => {
  it('returns undefined when an id is missing instead of throwing', () => {
    expect(byId([{ id: 'a' }], 'missing')).toBeUndefined()
    expect(byId([{ id: 'a' }], 'a')).toEqual({ id: 'a' })
  })

  it('sorts the links of a project and leaves out what it does not know', () => {
    const link = (type: string) => ({ type, url: `https://example.com/${type}` })
    const links = [link('website'), link('other'), link('repository'), link('docs')] as unknown as {
      type: (typeof linkTypes)[number]
      url: string
    }[]
    expect(projectLinks({ links })).toEqual(['repository', 'docs', 'website'].map(link))
    expect(projectLinks({ links: [link('website'), link('repository')] as typeof links })).toEqual(
      ['repository', 'website'].map(link),
    )
  })

  it('sorts by the start, the newest first', () => {
    const entries = [
      { id: 'a', start: '2020-09', end: null },
      { id: 'b', start: '2024-03', end: null },
    ]
    expect(newestFirst(entries).map((item) => item.id)).toEqual(['b', 'a'])
  })

  it.each(['unknown', '2026-00', '2026-13', '2026-1', '2026-01-01'])('rejects invalid history month %s', (date) => {
    for (const section of ['experience', 'education'] as const) {
      for (const field of ['start', 'end']) {
        const entries = enCv[section].map((entry) => ({ ...entry, [field]: date }))
        expect(isCvResponse({ ...enCv, [section]: entries })).toBe(false)
      }
    }
  })

  it('rejects empty or malformed API payloads', () => {
    expect(isCvResponse(null)).toBe(false)
    expect(isCvResponse({ experience: [], education: [], engagements: [], skills: [] })).toBe(false)
    expect(isProjectsResponse({ items: [], refreshed_at: null })).toBe(false)
    expect(isProjectsResponse('<html>404</html>')).toBe(false)
  })
})

describe('the tools', () => {
  const resolved = resolveTools((enCv as Cv).skills)

  it('include each tool once and resolve names from CV data with overrides', () => {
    expect(tools).toHaveLength(30)
    expect(new Set(tools.map((tool) => tool.skill)).size).toBe(30)
    expect(resolved).toHaveLength(30)
    expect(resolved.find((tool) => tool.skill === 'vmware')?.name).toBe('VMware')
    expect(resolved.find((tool) => tool.skill === 'opentofu')?.name).toBe('OpenTofu')
    expect(resolved.find((tool) => tool.skill === 'ai-coding-agents')?.name).toBe('Claude')
    expect(resolveTools([{ id: 'kubernetes', name: 'K8s' }]).map((t) => t.name)).toEqual(['K8s'])
  })

  it('assigns every draft mark to a layer and links each tool to its project', () => {
    expect(Object.keys(toolMarks).sort()).toEqual(tools.map((tool) => tool.skill).sort())
    expect(new Set(resolved.map((tool) => tool.layer))).toEqual(new Set(stackLayers))
    for (const tool of resolved) {
      if (tool.mark) expect(tool.mark.paths.length, tool.skill).toBeGreaterThan(0)
      expect(new URL(tool.home).protocol, tool.skill).toBe('https:')
    }
  })

  it('keeps the name, layer and link when a mark is removed', () => {
    const entry = tools.find((tool) => tool.skill === 'go')!
    const [tool] = resolveTools((enCv as Cv).skills, [{ ...entry, mark: undefined }])
    expect(tool).toEqual({ skill: 'go', name: 'Go', layer: entry.layer, home: entry.home, mark: undefined })
  })
})

describe('the sources of the site', () => {
  it('hold no email address: the address is a setting of the running site', () => {
    const found = ['app', 'data', 'i18n', 'shared']
      .flatMap((dir) => files(join(site, dir)))
      .filter((file) => !file.endsWith('.jpg'))
      .filter((file) => /[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(readFileSync(file, 'utf8')))
    expect(found).toEqual([])
  })
})
