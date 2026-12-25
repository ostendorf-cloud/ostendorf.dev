// SPDX-License-Identifier: Apache-2.0

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import deCv from '../data/cv/cv.de.json'
import enCv from '../data/cv/cv.en.json'
import { byId, newestFirst, projectName, type Cv } from '../shared/cv'
import { degrees, furtherProjects, layers, positions } from '../shared/layers'
import { employer, profiles } from '../shared/profile'
import { locales } from '../shared/settings'
import { contrast, logoColor, toolRows } from '../shared/tools'

// The content of the home page: the texts, the ids of what it shows, the CV copy and the profile.
const site = new URL('..', import.meta.url).pathname
const localeDir = join(site, 'i18n/locales')
const messages = (locale: string) => JSON.parse(readFileSync(join(localeDir, `${locale}.json`), 'utf8'))
const copies: [string, Cv][] = [
  ['de', deCv],
  ['en', enCv],
]
const tools = toolRows.flat()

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

  it('name the employer in a sentence with a place for the link and without the mail address', () => {
    expect(messages('en-US').contact.employer).toBe('I work at {employer}.')
    expect(messages('de-DE').contact.employer).toBe('Ich arbeite bei {employer}.')
  })

  it('do not call the tools as a whole open source: windkraft is not', () => {
    for (const locale of locales) {
      expect(JSON.stringify(messages(locale))).not.toMatch(/open[ -]source/i)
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

describe.each(copies)('the CV copy in %s', (language, cv) => {
  it('has every entry that the page shows', () => {
    expect(() => {
      for (const layer of layers) {
        for (const id of layer.engagements) byId(cv.engagements, id)
        for (const id of layer.projects) byId(cv.projects, id)
      }
      for (const id of furtherProjects) byId(cv.projects, id)
      for (const id of positions) byId(cv.experience, id)
      for (const id of degrees) byId(cv.education, id)
      for (const tool of tools) byId(cv.skills, tool.skill)
    }).not.toThrow()
  })

  it('has every engagement in exactly one layer', () => {
    const shown: string[] = layers.flatMap((layer) => [...layer.engagements])
    expect([...shown].sort()).toEqual(cv.engagements.map((item) => item.id).sort())
  })

  it('has a name, a summary and links for every own project that is shown large', () => {
    for (const id of layers.flatMap((layer) => [...layer.projects])) {
      const project = byId(cv.projects, id)
      expect(project.name, id).toBeTruthy()
      expect(project.summary, id).toBeTruthy()
      expect(project.links?.length, id).toBeGreaterThan(0)
    }
  })

  it('keeps only the sections that the site reads, and of the contact data only the city', () => {
    expect(Object.keys(cv).sort()).toEqual(
      [
        'contact',
        'education',
        'engagements',
        'experience',
        'language',
        'languages',
        'projects',
        'schema_version',
        'skill_categories',
        'skills',
      ].sort(),
    )
    expect(cv.language).toBe(language)
    expect(cv.contact).toEqual({ address: { city: 'Aachen' } })
    expect(JSON.stringify(cv)).not.toContain('"street"')
  })
})

describe('the helpers of the CV copy', () => {
  it('names a project without a name after its repository', () => {
    expect(projectName(byId(enCv.projects, 'ui'))).toBe('ui')
    expect(projectName(byId(enCv.projects, 'windkraft'))).toBe('windkraft')
  })

  it('sorts by the start, the newest first', () => {
    const entries = [
      { id: 'a', start: '2020-09', end: null },
      { id: 'b', start: '2024-03', end: null },
    ]
    expect(newestFirst(entries).map((item) => item.id)).toEqual(['b', 'a'])
  })
})

describe('the tools', () => {
  it('have three rows of ten tiles, each tool once', () => {
    expect(toolRows.map((row) => row.length)).toEqual([10, 10, 10])
    expect(new Set(tools.map((tool) => tool.skill)).size).toBe(30)
  })

  // A logo is added only after the rules of its owner were read, see shared/tools.ts.
  it('draw no logo whose owner forbids the use', () => {
    expect(tools.filter((tool) => tool.logo).map((tool) => tool.name)).toEqual([
      'Talos Linux',
      'Rancher',
      'VMware',
      'Ansible',
      'GitHub Actions',
      'Grafana',
      'TypeScript',
      'Vue.js',
      'Nuxt',
      'Linux',
      'Claude',
    ])
  })

  it('draw every logo with a contrast of at least 3 on its square', () => {
    for (const { name, logo } of tools) {
      if (logo) expect(contrast(logoColor(logo.color), logo.color), name).toBeGreaterThanOrEqual(3)
    }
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

  it('link GitHub, LinkedIn and the employer', () => {
    expect(profiles.map((link) => link.href)).toEqual([
      'https://github.com/simonostendorf',
      'https://www.linkedin.com/in/simonostendorf',
    ])
    expect(employer.href).toBe('https://stackmeister.com')
  })
})
