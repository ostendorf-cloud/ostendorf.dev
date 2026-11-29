import { onMounted, ref, watch, type Ref } from 'vue'
import { createClient, useLanguage } from '@ostendorf-cloud/govue'

/** The cv data the pages read, the JSON of cmd/api's GET /api/cv/{lang}
 *  (schema_version 1). Only the fields this site shows are typed. Optional
 *  keys are absent, and a release's own fields may be null. */
export interface CvProject {
  id: string
  github_repo: string
  description: string
  languages?: { name: string; bytes: number }[]
  latest_release?: {
    tag: string
    name: string | null
    url: string | null
    published_at: string | null
  }
}

export interface CvDocument {
  schema_version: number
  language: string
  projects: CvProject[]
  // The skills view, issue #6, types the rest of the document.
}

/** CvState is what a page renders: nothing yet, the document, or the neutral
 *  placeholder. Every failure is "unavailable": a 503 of the API, a network
 *  failure, a timeout, a document of another schema. The visitor can do
 *  nothing about the difference. */
export type CvState =
  { status: 'loading' } | { status: 'ready'; document: CvDocument } | { status: 'unavailable' }

const SCHEMA_VERSION = 1

/** isCvDocument is the one check of what the API answered. */
function isCvDocument(value: unknown): value is CvDocument {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const doc = value as Partial<CvDocument>
  return doc.schema_version === SCHEMA_VERSION && Array.isArray(doc.projects)
}

/** fetchCv reads the cv document of one language from this site's own API.
 *  It is the only request the data pages make, to the same origin only: a
 *  relative path through govue's client, which is the one place an app calls
 *  fetch. A failure of any kind resolves to null. */
export async function fetchCv(locale: string, signal?: AbortSignal): Promise<CvDocument | null> {
  try {
    const client = createClient({ baseUrl: '/api' })
    const doc = await client.get<unknown>(`/cv/${locale}`, { signal })
    return isCvDocument(doc) ? doc : null
  } catch {
    return null
  }
}

/** useCv loads the cv document in the browser, after mount: the prerender
 *  never fetches, so it writes the shell with the loading state (ADR 0001).
 *  A change of language loads the other document. */
export function useCv(): { state: Ref<CvState>; reload: () => Promise<void> } {
  const { locale } = useLanguage()
  const state = ref<CvState>({ status: 'loading' })
  let current = 0

  async function reload(): Promise<void> {
    const request = ++current
    state.value = { status: 'loading' }
    const document = await fetchCv(locale.value)
    if (request !== current) {
      return // a newer load replaced this one
    }
    state.value = document ? { status: 'ready', document } : { status: 'unavailable' }
  }

  onMounted(() => {
    void reload()
    watch(locale, () => void reload())
  })

  return { state, reload }
}

/** projectName is the name of a project on a page: the repository's own
 *  name, which is the one name the document carries. */
export function projectName(project: CvProject): string {
  const name = project.github_repo.split('/').pop()
  return name ? name : project.id
}

/** languageShares turns the language bytes into whole percentages, in the
 *  order the document gives them, largest first. A language with no bytes is
 *  dropped. A share under one percent is reported as 0 and shown as "<1". */
export function languageShares(project: CvProject): { name: string; percent: number }[] {
  const languages = (project.languages ?? []).filter((l) => l.bytes > 0)
  const total = languages.reduce((sum, l) => sum + l.bytes, 0)
  if (total === 0) {
    return []
  }
  return languages.map((l) => ({ name: l.name, percent: Math.round((l.bytes / total) * 100) }))
}

/** hasFacts is true when a project has anything for ProjectFacts to show: a
 *  description, language data or a release. A page that places the facts
 *  asks first, so a bare project leaves no empty box behind. */
export function hasFacts(project: CvProject): boolean {
  return (
    project.description.trim() !== '' ||
    languageShares(project).length > 0 ||
    (project.latest_release?.tag ?? '') !== ''
  )
}

/** safeUrl is the url when it is an https address, else undefined, so a
 *  link built from the document can never carry another scheme. */
export function safeUrl(url: string | null | undefined): string | undefined {
  return url?.startsWith('https://') ? url : undefined
}

/** repositoryUrl is the GitHub page of a project's repository. */
export function repositoryUrl(project: CvProject): string | undefined {
  return project.github_repo === '' ? undefined : `https://github.com/${project.github_repo}`
}

/** releaseDate formats a release's RFC 3339 timestamp in the page language,
 *  or returns undefined when there is none or it does not parse. */
export function releaseDate(value: string | null | undefined, locale: string): string | undefined {
  if (!value) {
    return undefined
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
}
