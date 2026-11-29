import { vi } from 'vitest'

import type { CvDocument } from './cv'

/** Shared by the tests of every page that reads the cv data. */

/** cvDocument is a document with a full project, a bare one and one with
 *  language data only, in that order. */
export function cvDocument(language = 'en'): CvDocument {
  return {
    schema_version: 1,
    language,
    projects: [
      {
        id: 'cv',
        github_repo: 'ostendorf-cloud/cv',
        description: 'The cv service.',
        languages: [
          { name: 'Go', bytes: 750 },
          { name: 'Shell', bytes: 249 },
          { name: 'Makefile', bytes: 1 },
        ],
        latest_release: {
          tag: 'v1.2.0',
          name: null,
          url: 'https://github.com/ostendorf-cloud/cv/releases/tag/v1.2.0',
          published_at: '2026-11-12T10:00:00Z',
        },
      },
      { id: 'bare', github_repo: 'ostendorf-cloud/bare', description: '' },
      {
        id: 'langs',
        github_repo: 'ostendorf-cloud/langs',
        description: 'Only languages.',
        languages: [{ name: 'TypeScript', bytes: 10 }],
      },
    ],
  }
}

/** stubFetch replaces the global fetch with a fake that answers every call
 *  with respond, and returns the fake so a test can read its calls. */
export function stubFetch(respond: () => Response | Promise<Response>) {
  const fake = vi.fn<typeof fetch>(() => Promise.resolve(respond()))
  vi.stubGlobal('fetch', fake)
  return fake
}

/** requestedUrl is the URL of call n of a fake fetch, resolved against the
 *  page origin the way the browser does. */
export function requestedUrl(fake: ReturnType<typeof stubFetch>, n = 0): URL {
  const input = fake.mock.calls[n][0]
  const text = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  return new URL(text, window.location.origin)
}

export function jsonResponse(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

export function unavailableResponse(): Response {
  return jsonResponse(
    { error: { code: 'unavailable', message: 'not available', request_id: 'r1' } },
    503,
    { 'Retry-After': '30' },
  )
}
