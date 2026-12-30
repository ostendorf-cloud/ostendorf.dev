// SPDX-License-Identifier: Apache-2.0

import type { Project } from './cv'

export type ProjectSort = 'release' | 'name'

export interface ProjectQuery {
  q: string
  status: string[]
  category: string[]
  technology: string[]
  license: string[]
  sort: ProjectSort
}

export interface FacetOption {
  value: string
  label: string
  count: number
}

export interface ProjectFacets {
  status: FacetOption[]
  category: FacetOption[]
  technology: FacetOption[]
  license: FacetOption[]
}

export const defaultSort: ProjectSort = 'release'
export const initialTechnologyLimit = 8

const stateOrder = ['active', 'maintained', 'in_development', 'archived'] as const
const licenseOrder = ['open_source', 'source_available'] as const

export function defaultProjectQuery(): ProjectQuery {
  return {
    q: '',
    status: [],
    category: [],
    technology: [],
    license: [],
    sort: defaultSort,
  }
}

export function activeFilterCount(query: ProjectQuery): number {
  return query.status.length + query.category.length + query.technology.length + query.license.length
}

export function hasActiveSelection(query: ProjectQuery): boolean {
  return query.q.trim() !== '' || activeFilterCount(query) > 0
}

function matchesSearch(project: Project, needle: string): boolean {
  if (!needle) return true
  if (project.name.toLowerCase().includes(needle)) return true
  if (project.summary.toLowerCase().includes(needle)) return true
  if (project.category.name.toLowerCase().includes(needle)) return true
  return project.technologies.some((tech) => tech.toLowerCase().includes(needle))
}

function matchesGroup(selected: readonly string[], test: () => boolean): boolean {
  return selected.length === 0 || test()
}

export type FacetGroup = 'status' | 'category' | 'technology' | 'license'

function matchesFilters(project: Project, query: ProjectQuery, exclude?: FacetGroup): boolean {
  const needle = query.q.trim().toLowerCase()
  if (!matchesSearch(project, needle)) return false
  if (exclude !== 'status' && !matchesGroup(query.status, () => query.status.includes(project.state))) {
    return false
  }
  if (exclude !== 'category' && !matchesGroup(query.category, () => query.category.includes(project.category.id))) {
    return false
  }
  if (
    exclude !== 'technology' &&
    !matchesGroup(query.technology, () => project.technologies.some((tech) => query.technology.includes(tech)))
  ) {
    return false
  }
  if (exclude !== 'license' && !matchesGroup(query.license, () => query.license.includes(project.license_kind))) {
    return false
  }
  return true
}

/** Filters projects by search and all four facet groups (OR within a group, AND across groups). */
export function filterProjects(projects: readonly Project[], query: ProjectQuery): Project[] {
  return projects.filter((project) => matchesFilters(project, query))
}

function releaseTime(project: Project): number | null {
  const raw = project.latest_release?.published_at
  if (!raw) return null
  const parsed = Date.parse(raw)
  return Number.isNaN(parsed) ? null : parsed
}

/** Sorts projects by latest release date descending (unreleased last by name) or by name. */
export function sortProjects(projects: readonly Project[], sort: ProjectSort, locale: string): Project[] {
  const compareName = (a: Project, b: Project) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' })
  return [...projects].sort((a, b) => {
    if (sort === 'name') return compareName(a, b)
    const ta = releaseTime(a)
    const tb = releaseTime(b)
    if (ta !== null && tb !== null && ta !== tb) return tb - ta
    if (ta !== null && tb === null) return -1
    if (ta === null && tb !== null) return 1
    return compareName(a, b)
  })
}

/** Puts entries into the order of keys that is on screen already. New entries follow in their own order. */
export function keepOrder<T>(entries: readonly T[], keys: readonly string[], keyOf: (entry: T) => string): T[] {
  const index = new Map(keys.map((key, i) => [key, i]))
  const place = (entry: T) => index.get(keyOf(entry)) ?? keys.length
  return [...entries].sort((a, b) => place(a) - place(b))
}

function rankIn(list: readonly string[], value: string): number {
  const idx = list.indexOf(value)
  return idx === -1 ? list.length : idx
}

/**
 * Computes facet options and dynamic counts against search and all other groups. The technologies
 * are ranked by their frequency in `ranked`, so fresh counts do not move them on screen.
 */
export function computeFacets(
  projects: readonly Project[],
  query: ProjectQuery,
  locale: string,
  ranked: readonly Project[] = projects,
): ProjectFacets {
  const statusPool = projects.filter((p) => matchesFilters(p, query, 'status'))
  const categoryPool = projects.filter((p) => matchesFilters(p, query, 'category'))
  const techPool = projects.filter((p) => matchesFilters(p, query, 'technology'))
  const licensePool = projects.filter((p) => matchesFilters(p, query, 'license'))

  // Status
  const statusValues = new Set([...projects.map((p) => p.state), ...query.status])
  const statusCounts = new Map<string, number>()
  for (const p of statusPool) statusCounts.set(p.state, (statusCounts.get(p.state) ?? 0) + 1)
  const status: FacetOption[] = [...statusValues]
    .sort((a, b) => {
      const diff = rankIn(stateOrder, a) - rankIn(stateOrder, b)
      return diff !== 0 ? diff : a.localeCompare(b)
    })
    .map((value) => ({ value, label: value, count: statusCounts.get(value) ?? 0 }))

  // Category
  const categoryLabels = new Map<string, string>()
  for (const p of projects) categoryLabels.set(p.category.id, p.category.name)
  for (const selected of query.category) {
    if (!categoryLabels.has(selected)) categoryLabels.set(selected, selected)
  }
  const categoryCounts = new Map<string, number>()
  for (const p of categoryPool) {
    categoryCounts.set(p.category.id, (categoryCounts.get(p.category.id) ?? 0) + 1)
  }
  const category: FacetOption[] = [...categoryLabels.entries()]
    .sort(([, a], [, b]) => a.localeCompare(b, locale, { sensitivity: 'base' }))
    .map(([value, label]) => ({ value, label, count: categoryCounts.get(value) ?? 0 }))

  // Technology: ordered by total frequency descending, then by name ascending.
  const frequency = new Map<string, number>()
  for (const tech of ranked.flatMap((p) => p.technologies)) frequency.set(tech, (frequency.get(tech) ?? 0) + 1)
  const techValues = new Set([...projects.flatMap((p) => p.technologies), ...query.technology])
  const techCounts = new Map<string, number>()
  for (const p of techPool) {
    for (const tech of p.technologies) {
      techCounts.set(tech, (techCounts.get(tech) ?? 0) + 1)
    }
  }
  const technology: FacetOption[] = [...techValues]
    .sort((a, b) => {
      const diff = (frequency.get(b) ?? 0) - (frequency.get(a) ?? 0)
      return diff !== 0 ? diff : a.localeCompare(b, locale, { sensitivity: 'base' })
    })
    .map((value) => ({ value, label: value, count: techCounts.get(value) ?? 0 }))

  // License kind
  const licenseValues = new Set([...projects.map((p) => p.license_kind), ...query.license])
  const licenseCounts = new Map<string, number>()
  for (const p of licensePool) {
    licenseCounts.set(p.license_kind, (licenseCounts.get(p.license_kind) ?? 0) + 1)
  }
  const license: FacetOption[] = [...licenseValues]
    .sort((a, b) => {
      const diff = rankIn(licenseOrder, a) - rankIn(licenseOrder, b)
      return diff !== 0 ? diff : a.localeCompare(b)
    })
    .map((value) => ({ value, label: value, count: licenseCounts.get(value) ?? 0 }))

  return { status, category, technology, license }
}

/** Splits the technology list into visible items (top N plus any selected) and the hidden count. */
export function visibleTechnologies(
  options: readonly FacetOption[],
  selected: readonly string[],
  expanded: boolean,
  limit = initialTechnologyLimit,
): { shown: FacetOption[]; hiddenCount: number } {
  if (expanded || options.length <= limit) {
    return { shown: [...options], hiddenCount: 0 }
  }
  const selectedSet = new Set(selected)
  const shown = options.filter((opt, index) => index < limit || selectedSet.has(opt.value))
  return { shown, hiddenCount: options.length - shown.length }
}

export type RawQueryValue = string | null | undefined | readonly (string | null | undefined)[]
export type RawQuery = Record<string, RawQueryValue>

function queryList(raw: RawQueryValue, allowed: ReadonlySet<string>): string[] {
  const values = Array.isArray(raw) ? raw : raw != null ? [raw] : []
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    if (typeof value !== 'string' || !allowed.has(value) || seen.has(value)) continue
    seen.add(value)
    result.push(value)
  }
  return result
}

function querySingle(raw: RawQueryValue): string {
  if (typeof raw === 'string') return raw
  if (Array.isArray(raw)) {
    const first = raw.find((item): item is string => typeof item === 'string')
    return first ?? ''
  }
  return ''
}

/** Parses URL query parameters against the known catalog values, ignoring unknown keys and values. */
export function parseProjectQuery(raw: RawQuery, projects: readonly Project[]): ProjectQuery {
  const validStatus = new Set(projects.map((p) => p.state))
  const validCategory = new Set(projects.map((p) => p.category.id))
  const validTech = new Set(projects.flatMap((p) => p.technologies))
  const validLicense = new Set(projects.map((p) => p.license_kind))

  const sortRaw = querySingle(raw.sort)
  const sort: ProjectSort = sortRaw === 'name' || sortRaw === 'release' ? sortRaw : defaultSort

  return {
    q: querySingle(raw.q).trim(),
    status: validStatus.size > 1 ? queryList(raw.status, validStatus) : [],
    category: queryList(raw.category, validCategory),
    technology: queryList(raw.technology, validTech),
    license: queryList(raw.license, validLicense),
    sort,
  }
}

/** Serializes a ProjectQuery into URL query parameters, omitting defaults. */
export function serializeProjectQuery(query: ProjectQuery): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {}
  const q = query.q.trim()
  if (q !== '') out.q = q
  if (query.status.length > 0) out.status = [...query.status]
  if (query.category.length > 0) out.category = [...query.category]
  if (query.technology.length > 0) out.technology = [...query.technology]
  if (query.license.length > 0) out.license = [...query.license]
  if (query.sort !== defaultSort) out.sort = query.sort
  return out
}

export function toggleValue(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function formatReleaseDate(iso: string | null, locale: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
