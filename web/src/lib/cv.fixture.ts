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
    skill_categories: [
      { id: 'programming', name: 'Programming', order: 1 },
      { id: 'platforms', name: 'Platforms', order: null },
      { id: 'unused', name: 'Unused', order: null },
    ],
    skills: [
      {
        id: 'bash',
        name: 'Bash',
        level: 'working',
        evidence: [],
        category: 'programming',
      },
      {
        id: 'go',
        name: 'Go',
        level: 'proficient',
        evidence: [
          { type: 'project', ref: 'cv' },
          { type: 'project', ref: 'cv' },
          { type: 'project', ref: 'ghost' },
          { type: 'experience', ref: 'some-job' },
          { type: 'certificate', ref: 'cka' },
          { type: 'certificate', ref: 'cka' },
          { type: 'certificate', ref: 'tf' },
          { type: 'certificate', ref: 'aws' },
          { type: 'certificate', ref: 'some-cert' },
        ],
        category: 'programming',
      },
      {
        // A skill without evidence. The API sends an empty list, and null reads the same.
        id: 'rust',
        name: 'Rust',
        level: 'familiar',
        evidence: null,
        category: 'programming',
      },
      {
        id: 'k8s',
        name: 'Kubernetes',
        level: 'expert',
        evidence: [{ type: 'project', ref: 'langs' }],
        category: 'platforms',
      },
      { id: 'odd', name: 'Odd level', level: 'wizard', evidence: null, category: 'platforms' },
      { id: 'lost', name: 'Lost', level: 'working', evidence: null, category: 'gone' },
    ],
    tools: [
      { id: 'tmux', name: 'tmux', group: 'command-line', description: 'Terminal sessions.' },
      { id: 'mac', name: 'MacBook', group: 'workstation', description: 'The daily machine.' },
      { id: 'nvim', name: 'Neovim', group: 'command-line', description: '' },
      { id: 'new', name: 'Gadget', group: 'new-group', description: 'A group of a later release.' },
    ],
    certificates: [
      { id: 'cka', name: 'CKA', issuer: 'CNCF', issued: '2019-03', valid_until: '2020-03' },
      {
        id: 'tf',
        name: 'Terraform Associate',
        issuer: 'HashiCorp',
        issued: '2024-05',
        valid_until: '2999-12',
      },
      {
        id: 'aws',
        name: 'Solutions Architect',
        issuer: 'AWS',
        issued: '2021-01',
        valid_until: null,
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

/** stubXhr makes constructing an XMLHttpRequest throw, so a page that
 *  reaches for one fails its test. */
export function stubXhr(): void {
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      constructor() {
        throw new Error('XMLHttpRequest constructed')
      }
    },
  )
}

/** emptyElements is every element below root that has no child element and
 *  no text: the empty box a layout leaves behind when a part has nothing to
 *  show. */
export function emptyElements(root: Element): Element[] {
  return [...root.querySelectorAll('*')].filter(
    (element) => element.children.length === 0 && (element.textContent ?? '').trim() === '',
  )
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
