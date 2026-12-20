// SPDX-License-Identifier: Apache-2.0

import type { components } from '../../shared/api.gen'

// The client of the contact form: two requests on the types generated from api/openapi.yaml, and
// the mapping from each problem code of the API to a message key. No generated runtime.

type Schemas = components['schemas']
export type Challenge = Schemas['ContactChallenge']
export type Message = Schemas['ContactMessage']
export type ProblemCode = Schemas['ProblemCode']
export type FieldCode = Schemas['FieldCode']

/** The limits of the API, in characters. The form checks them before it sends. */
export const limits = { name: 200, email: 254, message: 5000 } as const
export type LimitedField = keyof typeof limits

/** The fields that an error can name. */
export const formFields = ['name', 'email', 'message', 'consent'] as const
export type FormField = (typeof formFields)[number]

/** The number of characters as the API counts them: Unicode code points. */
export function characterCount(value: string): number {
  return [...value].length
}

/** A refusal of the API, or a failure to reach it (`network`). */
export class ContactError extends Error {
  readonly code: ProblemCode | 'network' | 'unknown'
  readonly status: number
  readonly fields: Partial<Record<FormField, FieldCode>>
  /** Seconds until a new request may succeed, from `Retry-After`. */
  readonly retryAfter: number | null

  constructor(
    code: ContactError['code'],
    status: number,
    fields: ContactError['fields'] = {},
    retryAfter: number | null = null,
  ) {
    super(code)
    this.name = 'ContactError'
    this.code = code
    this.status = status
    this.fields = fields
    this.retryAfter = retryAfter
  }
}

export interface ContactClientOptions {
  /** The address of the API below the site, for example `/api`. */
  base: string
  fetch?: typeof fetch
}

export interface ContactClient {
  createChallenge: (signal?: AbortSignal) => Promise<Challenge>
  createMessage: (message: Message, signal?: AbortSignal) => Promise<void>
}

const problemCodes: readonly string[] = [
  'invalid_request',
  'validation_failed',
  'not_configured',
  'pow_required',
  'pow_invalid',
  'pow_expired',
  'pow_too_fast',
  'pow_replay',
  'pow_busy',
  'rate_limited',
  'mail_limit',
  'too_large',
  'unsupported_media_type',
  'origin_refused',
  'send_failed',
  'internal_error',
] satisfies ProblemCode[]

async function refusal(response: Response): Promise<ContactError> {
  let code: ContactError['code'] = 'unknown'
  let fields: ContactError['fields'] = {}
  try {
    const body = (await response.json()) as Partial<Schemas['Problem']>
    if (typeof body.code === 'string' && problemCodes.includes(body.code)) code = body.code
    if (body.fields && typeof body.fields === 'object') fields = body.fields
  } catch {
    // A body that is no problem document leaves the code unknown.
  }
  const header = Number(response.headers.get('Retry-After'))
  return new ContactError(code, response.status, fields, Number.isFinite(header) && header > 0 ? header : null)
}

export function createContactClient(options: ContactClientOptions): ContactClient {
  const base = options.base.replace(/\/+$/, '')
  const send = async (path: string, init: RequestInit): Promise<Response> => {
    const doFetch = options.fetch ?? fetch
    let response: Response
    try {
      // No cookie and no credentials: the routes are stateless.
      response = await doFetch(`${base}${path}`, { ...init, credentials: 'omit', cache: 'no-store' })
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') throw caught
      throw new ContactError('network', 0)
    }
    if (!response.ok) throw await refusal(response)
    return response
  }
  return {
    createChallenge: async (signal) => {
      const response = await send('/v1/contact-challenges', { method: 'POST', signal })
      return (await response.json()) as Challenge
    },
    createMessage: async (message, signal) => {
      await send('/v1/contact-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
        signal,
      })
    },
  }
}

/** The key of the text of each field code. */
export const fieldKeys: Record<FieldCode, string> = {
  required: 'contact.error.required',
  too_long: 'contact.error.tooLong',
  invalid_chars: 'contact.error.invalidChars',
  non_ascii_email: 'contact.error.nonAsciiEmail',
  invalid: 'contact.error.invalid',
  consent_required: 'contact.error.consentRequired',
}

/** The key of the text of each problem code, and of the one with a time to wait. */
export const problemKeys: Record<ProblemCode, { key: string; waitKey?: string }> = {
  invalid_request: { key: 'contact.error.invalidRequest' },
  validation_failed: { key: 'contact.error.invalidRequest' },
  not_configured: { key: 'contact.error.notConfigured' },
  pow_required: { key: 'contact.error.powRequired' },
  pow_invalid: { key: 'contact.error.powInvalid' },
  pow_expired: { key: 'contact.error.powExpired' },
  pow_too_fast: { key: 'contact.error.powTooFast' },
  pow_replay: { key: 'contact.error.powReplay' },
  pow_busy: { key: 'contact.error.powBusy', waitKey: 'contact.error.powBusyWait' },
  rate_limited: { key: 'contact.error.rateLimited', waitKey: 'contact.error.rateLimitedWait' },
  mail_limit: { key: 'contact.error.mailLimit', waitKey: 'contact.error.mailLimitWait' },
  too_large: { key: 'contact.error.tooLarge' },
  unsupported_media_type: { key: 'contact.error.generic' },
  origin_refused: { key: 'contact.error.refused' },
  send_failed: { key: 'contact.error.sendFailed' },
  internal_error: { key: 'contact.error.generic' },
}

/** The key of the text of a failure that is not a refusal of the API. */
export const networkKey = 'contact.error.network'
export const solverKey = 'contact.error.solver'
export const genericKey = 'contact.error.generic'

/** How long to wait, as the key of a text and its count. A time under a minute counts as one. */
export function waitText(seconds: number): { key: string; n: number } {
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  if (minutes < 60) return minutes === 1 ? { key: 'contact.wait.minute', n: 1 } : { key: 'contact.wait.minutes', n: minutes }
  const hours = Math.ceil(minutes / 60)
  return hours === 1 ? { key: 'contact.wait.hour', n: 1 } : { key: 'contact.wait.hours', n: hours }
}

/** What to show for a refusal: the key, and the time to wait when the text has one. */
export function describeError(error: ContactError): { key: string; wait: { key: string; n: number } | null } {
  if (error.code === 'network') return { key: networkKey, wait: null }
  if (error.code === 'unknown') return { key: genericKey, wait: null }
  const entry = problemKeys[error.code]
  if (entry.waitKey && error.retryAfter !== null) {
    return { key: entry.waitKey, wait: waitText(error.retryAfter) }
  }
  return { key: entry.key, wait: null }
}
