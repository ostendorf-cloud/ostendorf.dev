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

/** The four levels of a skill, lowest first. cvd refuses any other value. */
export const SKILL_LEVELS = ['familiar', 'working', 'proficient', 'expert'] as const
export type SkillLevel = (typeof SKILL_LEVELS)[number]

/** CvEvidence points from a skill to the entry that shows it: type is
 *  project or certificate, ref the id of an entry of that type. The API
 *  serves project and certificate evidence only and drops any other entry,
 *  so no experience ref reaches the browser. */
export interface CvEvidence {
  type: string
  ref: string
}

/** CvSkill is one skill. evidence is a list, empty when the skill has none.
 *  The type also allows null, so a missing list reads as no evidence. */
export interface CvSkill {
  id: string
  name: string
  level: string
  evidence: CvEvidence[] | null
  category: string
}

/** CvSkillCategory is one skill group. The list is already in display order. */
export interface CvSkillCategory {
  id: string
  name: string
  order: number | null
}

/** CvTool is one tool. group is one of cvd's enumerated groups. */
export interface CvTool {
  id: string
  name: string
  group: string
  description: string
}

/** CvCertificate is one certificate. issued and valid_until are YYYY-MM, and
 *  valid_until is null for a certificate that does not expire. */
export interface CvCertificate {
  id: string
  name: string
  issuer: string
  issued: string
  valid_until: string | null
}

export interface CvDocument {
  schema_version: number
  language: string
  projects: CvProject[]
  skills: CvSkill[]
  skill_categories: CvSkillCategory[]
  tools: CvTool[]
  certificates: CvCertificate[]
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
  return (
    doc.schema_version === SCHEMA_VERSION &&
    Array.isArray(doc.projects) &&
    Array.isArray(doc.skills) &&
    Array.isArray(doc.skill_categories) &&
    Array.isArray(doc.tools) &&
    Array.isArray(doc.certificates)
  )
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

/** skillLevel narrows a level of the document to one of the four, or
 *  undefined for a value this site does not know, which then shows no level
 *  rather than a guess. */
export function skillLevel(value: string): SkillLevel | undefined {
  return SKILL_LEVELS.find((level) => level === value)
}

/** SkillGroup is one category with its skills. name is undefined for the
 *  skills whose category the document does not list. */
export interface SkillGroup {
  id: string
  name: string | undefined
  skills: CvSkill[]
}

/** groupSkills puts the skills under their categories, in the display order
 *  of the document. Within a category the higher level comes first and the
 *  document's own order breaks a tie, the order the PDF of the cv uses. A
 *  category with no skill is left out, and skills of an unlisted category
 *  come last in a group of their own. */
export function groupSkills(document: CvDocument): SkillGroup[] {
  const rank = (skill: CvSkill) => SKILL_LEVELS.indexOf(skill.level as SkillLevel)
  const byLevel = (a: CvSkill, b: CvSkill) => rank(b) - rank(a)

  const known = new Set(document.skill_categories.map((c) => c.id))
  const groups: SkillGroup[] = document.skill_categories.map((c) => ({
    id: c.id,
    name: c.name,
    skills: document.skills.filter((s) => s.category === c.id).sort(byLevel),
  }))
  groups.push({
    id: '',
    name: undefined,
    skills: document.skills.filter((s) => !known.has(s.category)).sort(byLevel),
  })
  return groups.filter((g) => g.skills.length > 0)
}

/** ProjectEvidence is one project a skill points to. hasPage is true when the
 *  document lists the project, so the site has a page for it. */
export interface ProjectEvidence {
  id: string
  name: string
  hasPage: boolean
}

/** projectEvidence is the projects a skill's evidence names, in the order of
 *  the skill, each once. A project the document does not list keeps its id
 *  as the name and has no page. The other evidence types name entries the
 *  API does not serve, so they are not here. */
export function projectEvidence(skill: CvSkill, document: CvDocument): ProjectEvidence[] {
  const seen = new Set<string>()
  const found: ProjectEvidence[] = []
  for (const item of skill.evidence ?? []) {
    if (item.type !== 'project' || item.ref === '' || seen.has(item.ref)) {
      continue
    }
    seen.add(item.ref)
    const project = document.projects.find((p) => p.id === item.ref)
    found.push(
      project
        ? { id: project.id, name: projectName(project), hasPage: true }
        : { id: item.ref, name: item.ref, hasPage: false },
    )
  }
  return found
}

/** CertificateEvidence is one certificate a skill points to. expired is true
 *  when valid_until lies before the current month. */
export interface CertificateEvidence {
  id: string
  name: string
  issuer: string
  expired: boolean
}

/** isExpired is true when validUntil, a YYYY-MM month, is before the month
 *  of now, in UTC like the PDF of cvd. No value, or one that is not a month,
 *  is not expired. */
export function isExpired(validUntil: string | null, now: Date): boolean {
  if (validUntil === null || !/^\d{4}-(0[1-9]|1[0-2])$/.test(validUntil)) {
    return false
  }
  return validUntil < now.toISOString().slice(0, 7)
}

/** certificateEvidence is the certificates a skill's evidence names, in the
 *  order of the skill, each once. A certificate the document does not list
 *  has no name to show and is left out. */
export function certificateEvidence(
  skill: CvSkill,
  document: CvDocument,
  now: Date = new Date(),
): CertificateEvidence[] {
  const seen = new Set<string>()
  const found: CertificateEvidence[] = []
  for (const item of skill.evidence ?? []) {
    if (item.type !== 'certificate' || seen.has(item.ref)) {
      continue
    }
    seen.add(item.ref)
    const certificate = document.certificates.find((c) => c.id === item.ref)
    if (certificate) {
      found.push({
        id: certificate.id,
        name: certificate.name,
        issuer: certificate.issuer,
        expired: isExpired(certificate.valid_until, now),
      })
    }
  }
  return found
}

/** TOOL_GROUPS is cvd's enumerated tool groups, in the order a page shows them. */
export const TOOL_GROUPS = [
  'workstation',
  'editor-shell',
  'command-line',
  'homelab-hardware',
  'homelab-platform',
] as const

/** ToolGroup is one group with its tools, in the document's order. */
export interface ToolGroup {
  id: string
  tools: CvTool[]
}

/** groupTools puts the tools under their groups, the known groups in cvd's
 *  order first, then any group this site has no name for, in the order the
 *  document first uses it. */
export function groupTools(tools: CvTool[]): ToolGroup[] {
  const ids: string[] = [...TOOL_GROUPS]
  for (const tool of tools) {
    if (!ids.includes(tool.group)) {
      ids.push(tool.group)
    }
  }
  return ids
    .map((id) => ({ id, tools: tools.filter((t) => t.group === id) }))
    .filter((g) => g.tools.length > 0)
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
