// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { apiBase, mailtoLink, normalizeUrl, pageUrl, readSettings, variables } from '../shared/settings'

describe('readSettings', () => {
  it('has the public repository and no legal link and no email address as defaults', () => {
    expect(readSettings({})).toEqual({
      siteUrl: 'https://example.com',
      repositoryUrl: 'https://github.com/ostendorf-cloud/ostendorf.dev',
      imprintUrl: '',
      privacyUrl: '',
      contactEmail: '',
      apiUrl: '',
    })
  })

  it('takes every address from its variable and drops a trailing slash', () => {
    const settings = readSettings({
      [variables.siteUrl]: 'https://example.com/',
      [variables.imprintUrl]: 'https://legal.example.com/imprint',
      [variables.privacyUrl]: 'https://legal.example.com/privacy/',
      [variables.repositoryUrl]: 'https://git.example.com/org/site///',
    })
    expect(settings).toMatchObject({
      siteUrl: 'https://example.com',
      imprintUrl: 'https://legal.example.com/imprint',
      privacyUrl: 'https://legal.example.com/privacy',
      repositoryUrl: 'https://git.example.com/org/site',
    })
  })

  it('takes the email address as it is', () => {
    expect(readSettings({ [variables.contactEmail]: ' me@example.com ' }).contactEmail).toBe('me@example.com')
  })

  it('treats an empty variable as unset', () => {
    expect(readSettings({ [variables.imprintUrl]: '  ' }).imprintUrl).toBe('')
    expect(readSettings({ [variables.siteUrl]: '  ' }).siteUrl).toBe('https://example.com')
  })

  it('refuses a value that is no http address and names the variable', () => {
    expect(() => readSettings({ [variables.imprintUrl]: 'imprint.example.com' })).toThrow(/IMPRINT_URL/)
    expect(() => readSettings({ [variables.repositoryUrl]: 'ftp://example.com' })).toThrow(/http/)
  })

  it('holds no email address in its defaults: the repository names none', () => {
    expect(JSON.stringify(readSettings({}))).not.toContain('@')
  })
})

describe('normalizeUrl', () => {
  it('refuses a query and a fragment', () => {
    expect(() => normalizeUrl('X', 'https://example.com/?a=1')).toThrow(/query/)
    expect(() => normalizeUrl('X', 'https://example.com/#a')).toThrow(/fragment/)
  })
})

describe('mailtoLink', () => {
  it('has no link without an address', () => {
    expect(mailtoLink(readSettings({}))).toBeNull()
  })

  it('names the address of the setting', () => {
    expect(mailtoLink(readSettings({ [variables.contactEmail]: 'me@example.com' }))).toBe(
      'mailto:me@example.com',
    )
  })
})

describe('apiBase', () => {
  it('is below the base path of the site without an address of the API', () => {
    expect(apiBase(readSettings({}), '/')).toBe('/api')
    expect(apiBase(readSettings({}), '/site/')).toBe('/site/api')
  })

  it('is the address of the API without /api, also below a base path', () => {
    const settings = { ...readSettings({}), apiUrl: 'https://api.example.com/' }
    expect(apiBase(settings, '/site/')).toBe('https://api.example.com')
  })
})

describe('pageUrl', () => {
  it('puts the locale into the address of the page', () => {
    expect(pageUrl(readSettings({}), 'de-DE')).toBe('https://example.com/de-DE')
  })
})
