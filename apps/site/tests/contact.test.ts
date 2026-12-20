// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import {
  characterCount,
  ContactError,
  createContactClient,
  describeError,
  fieldKeys,
  problemKeys,
  waitText,
} from '../app/utils/contact'
import en from '../i18n/locales/en-US.json'
import de from '../i18n/locales/de-DE.json'

function lookup(messages: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages)
}

function problem(status: number, body: object, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  })
}

describe('problem codes', () => {
  it.each(Object.entries(problemKeys))('%s has a text in both languages', (_code, entry) => {
    for (const key of [entry.key, entry.waitKey].filter((k): k is string => k !== undefined)) {
      expect(typeof lookup(en, key), key).toBe('string')
      expect(typeof lookup(de, key), key).toBe('string')
    }
  })

  it.each(Object.entries(fieldKeys))('field code %s has a text in both languages', (_code, key) => {
    expect(typeof lookup(en, key), key).toBe('string')
    expect(typeof lookup(de, key), key).toBe('string')
  })

  it('maps each code to its key', () => {
    const keyOf = (code: ContactError['code'], retryAfter: number | null = null) =>
      describeError(new ContactError(code, 400, {}, retryAfter)).key
    expect(keyOf('pow_too_fast')).toBe('contact.error.powTooFast')
    expect(keyOf('origin_refused')).toBe('contact.error.refused')
    expect(keyOf('send_failed')).toBe('contact.error.sendFailed')
    expect(keyOf('network')).toBe('contact.error.network')
    expect(keyOf('unknown')).toBe('contact.error.generic')
  })

  it('uses the text with a time only when Retry-After is known', () => {
    expect(describeError(new ContactError('rate_limited', 429, {}, null))).toEqual({
      key: 'contact.error.rateLimited',
      wait: null,
    })
    expect(describeError(new ContactError('mail_limit', 503, {}, 1800))).toEqual({
      key: 'contact.error.mailLimitWait',
      wait: { key: 'contact.wait.minutes', n: 30 },
    })
  })
})

describe('waitText', () => {
  it.each([
    [1, 'contact.wait.minute', 1],
    [60, 'contact.wait.minute', 1],
    [61, 'contact.wait.minutes', 2],
    [3540, 'contact.wait.minutes', 59],
    [3600, 'contact.wait.hour', 1],
    [3601, 'contact.wait.hours', 2],
    [7300, 'contact.wait.hours', 3],
  ])('%i seconds', (seconds, key, n) => {
    expect(waitText(seconds)).toEqual({ key, n })
  })
})

describe('characterCount', () => {
  it('counts code points, as the API does', () => {
    expect(characterCount('aä😀')).toBe(3)
  })
})

describe('createContactClient', () => {
  it('posts the message as JSON without credentials', async () => {
    const seen: { url: string; init: RequestInit }[] = []
    const client = createContactClient({
      base: '/base/api/',
      fetch: async (url, init) => {
        seen.push({ url: String(url), init: init ?? {} })
        return new Response('{"status":"sent"}', { status: 201 })
      },
    })
    await client.createMessage({ name: 'A', email: 'a@example.org', message: 'm', consent: true })
    expect(seen[0]!.url).toBe('/base/api/v1/contact-messages')
    expect(seen[0]!.init.method).toBe('POST')
    expect(seen[0]!.init.credentials).toBe('omit')
    expect(seen[0]!.init.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it('reads the code, the fields and Retry-After of a refusal', async () => {
    const client = createContactClient({
      base: '/api',
      fetch: async () =>
        problem(422, { code: 'validation_failed', fields: { consent: 'consent_required' } }, { 'Retry-After': '7' }),
    })
    await expect(client.createMessage({ name: '', email: '', message: '', consent: false })).rejects.toMatchObject({
      code: 'validation_failed',
      status: 422,
      fields: { consent: 'consent_required' },
      retryAfter: 7,
    })
  })

  it('treats a body that is no problem as unknown', async () => {
    const client = createContactClient({ base: '/api', fetch: async () => new Response('oops', { status: 500 }) })
    await expect(client.createChallenge()).rejects.toMatchObject({ code: 'unknown', status: 500 })
  })

  it('reports a lost connection as network', async () => {
    const client = createContactClient({
      base: '/api',
      fetch: async () => {
        throw new TypeError('failed')
      },
    })
    await expect(client.createChallenge()).rejects.toMatchObject({ code: 'network' })
  })
})
