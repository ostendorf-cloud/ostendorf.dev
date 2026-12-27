// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import deCv from '../data/cv/cv.de.json'
import enCv from '../data/cv/cv.en.json'
import { byId, displayProject, linkTypes, newestFirst, projectLinks, type Cv } from '../shared/cv'
import { degrees, engagements, positions, previews, repositories } from '../shared/layers'
import { employer, profiles } from '../shared/profile'
import { locales } from '../shared/settings'
import { tools } from '../shared/tools'

// The content of the home page: the texts, the ids of what it shows, the CV copy and the profile.
const site = new URL('..', import.meta.url).pathname
const localeDir = join(site, 'i18n/locales')
const messages = (locale: string) => JSON.parse(readFileSync(join(localeDir, `${locale}.json`), 'utf8'))
const copies: [string, Cv][] = [
  ['de', deCv],
  ['en', enCv],
]
const shownProjects = [...previews, ...repositories]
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
      for (const id of engagements) byId(cv.engagements, id)
      for (const id of shownProjects) byId(cv.projects, id)
      for (const id of positions) byId(cv.experience, id)
      for (const id of degrees) byId(cv.education, id)
      for (const tool of tools) byId(cv.skills, tool.skill)
    }).not.toThrow()
  })

  it('shows every engagement and every project except this site once', () => {
    expect([...engagements].sort()).toEqual(cv.engagements.map((item) => item.id).sort())
    expect([...shownProjects].sort()).toEqual(cv.projects.map((item) => item.id).filter((id) => id !== 'ostendorf-dev').sort())
    expect(shownProjects.slice(0, 3)).toEqual(['windkraft', 'wishlist', 'solobill'])
    expect(repositories).toEqual(['ui', 'gitcd', 'cv'])
    expect(previews.at(-1)).toBe('calbridge')
  })

  it('has localized copy and both preview sizes in each theme', () => {
    for (const locale of locales) {
      expect(Object.keys(messages(locale).work.results)).toEqual(engagements)
      expect(Object.keys(messages(locale).products.items)).toEqual(shownProjects)
      for (const id of repositories) {
        expect(messages(locale).products.items[id].line).toBeTruthy()
        expect(messages(locale).products.items[id].alt).toBeUndefined()
      }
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

  it('adds public sites without changing the imported names or repository links', () => {
    for (const id of shownProjects) {
      const original = byId(cv.projects, id)
      const project = displayProject(original)
      expect(project.name).toBe(id === 'wishlist' ? 'My Wishes' : original.name)
      const links = projectLinks(project)
      expect(links[0]).toEqual(projectLinks(original)[0])
      if (id === 'wishlist') expect(links[1]?.url).toBe('https://my-wishes.de')
      else if (id === 'solobill') expect(links[1]?.url).toBe('https://solobill.de')
      else expect(links).toEqual(projectLinks(original))
    }
  })

  it('has a name without a prefix for every shown project, and shows no archived one', () => {
    for (const id of shownProjects) {
      const project = byId(cv.projects, id)
      expect(project.name, id).toBeTruthy()
      expect(project.name, id).not.toContain('/')
      expect(project.state, id).not.toBe('archived')
    }
  })

  // A type that the page does not know would disappear from it without notice.
  it('gives the shown projects only link types that are known and have a label', () => {
    const types = new Set(shownProjects.flatMap((id) => byId(cv.projects, id).links ?? []).map((link) => link.type))
    for (const type of types) {
      expect(linkTypes).toContain(type)
      for (const locale of locales) expect(messages(locale).work.links[type], `${locale} ${type}`).toBeTruthy()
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
  it('sorts the links of a project and leaves out what it does not know', () => {
    const link = (type: string) => ({ type, url: `https://example.com/${type}` })
    const links = [link('demo'), link('website'), link('other'), link('repository'), link('docs')]
    expect(projectLinks({ links })).toEqual(['repository', 'docs', 'website', 'demo'].map(link))
    expect(projectLinks({ links: [link('website'), link('repository')] })).toEqual(
      ['repository', 'website'].map(link),
    )
  })

  it('has no links for a project without them', () => {
    expect(projectLinks({})).toEqual([])
    expect(projectLinks({ links: null })).toEqual([])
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
  it('include each tool once', () => {
    expect(tools).toHaveLength(30)
    expect(new Set(tools.map((tool) => tool.skill)).size).toBe(30)
  })

  // Another logo is added only after the rules of its owner were read, see logos.md.
  it('draw a logo only where the rules of its owner allow it', () => {
    expect(tools.filter((tool) => tool.logo).map((tool) => tool.name)).toEqual([
      'OpenStack',
      'Kubernetes',
      'Cilium',
      'Ceph',
      'Helm',
      'Flux',
      'OpenTofu',
      'Prometheus',
      'OpenBao',
      'Keycloak',
      'Harbor',
      'TypeScript',
      'Vue.js',
      'Python',
      'Linux',
    ])
  })

  it('have a file for every logo and no file that no tile shows', () => {
    const used = tools.flatMap((tool) => (tool.logo ? [tool.logo.src] : []))
    for (const src of used) expect(existsSync(join(site, 'public', src)), src).toBe(true)
    expect(readdirSync(join(site, 'public/logos')).sort()).toEqual(used.map((src) => src.slice('/logos/'.length)).sort())
  })

  // The files are the official ones, byte for byte: no logo is recolored.
  it('list every logo file with its checksum, and every tool, in logos.md', () => {
    const list = readFileSync(join(site, 'logos.md'), 'utf8')
    for (const { name, logo } of tools) {
      expect(list, name).toContain(`| ${name} |`)
      if (logo) {
        const sum = createHash('sha256').update(readFileSync(join(site, 'public', logo.src))).digest('hex')
        expect(list, name).toContain(sum)
      }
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
