// SPDX-License-Identifier: Apache-2.0

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { employer, profiles } from '../shared/profile'
import { locales } from '../shared/settings'

// The content of the home page: the texts in both languages and the profile links.
const localeDir = new URL('../i18n/locales/', import.meta.url).pathname
const messages = (locale: string) => JSON.parse(readFileSync(join(localeDir, `${locale}.json`), 'utf8'))

describe('the message files', () => {
  it('have a file for every locale of the site', () => {
    const files = readdirSync(localeDir)
      .map((name) => name.replace(/\.json$/, ''))
      .sort()
    expect(files).toEqual([...locales].sort())
  })

  it('say the role with a place for the link to the employer', () => {
    expect(messages('en-US').home.role).toBe('DevOps & Cloud Engineer at {employer}.')
    expect(messages('de-DE').home.role).toBe('DevOps & Cloud Engineer bei {employer}.')
  })

  it('introduce the site without a promise of pages that it does not have', () => {
    expect(messages('en-US').home.intro).toBe(
      'This is the developer site of Simon Ostendorf. The links below reach me.',
    )
    expect(messages('de-DE').home.intro).toBe(
      'Dies ist die Entwicklerseite von Simon Ostendorf. Über die Links unten bin ich erreichbar.',
    )
    for (const locale of locales) {
      expect(messages(locale).home.intro).not.toMatch(/project|skill|form|Projekt|Fähigkeit|Formular/i)
    }
  })

  it('speaks of the owner in the first person in German', () => {
    expect(messages('de-DE').home.intro).toMatch(/bin ich erreichbar/)
  })

  it('have the texts of the page for an unknown address', () => {
    expect(messages('en-US').error).toEqual({
      title: 'Page not found',
      text: 'The page you were looking for does not exist.',
      home: 'Back to the home page',
    })
    expect(messages('de-DE').error).toEqual({
      title: 'Seite nicht gefunden',
      text: 'Die gesuchte Seite existiert nicht.',
      home: 'Zurück zur Startseite',
    })
  })

  it('have the copyright line with the year as a placeholder', () => {
    expect(messages('en-US').footer.copyright).toBe('© {year} Simon Ostendorf')
    expect(messages('de-DE').footer.copyright).toBe('© {year} Simon Ostendorf')
  })
})

describe('the profile', () => {
  const profile = readFileSync(new URL('../shared/profile.ts', import.meta.url), 'utf8')

  it('links GitHub, LinkedIn and the employer', () => {
    expect(profiles.map((link) => link.href)).toEqual([
      'https://github.com/simonostendorf',
      'https://www.linkedin.com/in/simonostendorf',
    ])
    expect(employer.href).toBe('https://stackmeister.com')
  })

  it('holds no email address: the address is a setting of the running site', () => {
    expect(profile).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/)
  })
})
