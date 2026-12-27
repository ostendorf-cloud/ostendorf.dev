// SPDX-License-Identifier: Apache-2.0

// The types of the CV copy in data/cv and pure functions on it. The copy is written by
// scripts/cv_import.py from the data of ostendorf-cloud/cv.

export interface Period {
  id: string
  start: string
  /** Null while it goes on. */
  end: string | null
}

export interface Position extends Period {
  employer: string
  title: string
}

export interface Degree extends Period {
  institution: string
  degree: string
}

export interface Engagement extends Period {
  title: string
  industry: string
  summary: string
}

/** The link types that the page shows, in the order in which it shows them. */
export const linkTypes = ['repository', 'docs', 'website', 'demo'] as const

export type LinkType = (typeof linkTypes)[number]

export interface Project {
  id: string
  name: string
  summary?: string | null
  description: string
  github_repo: string
  links?: { type: string; url: string }[] | null
  state?: string | null
}

export interface Cv {
  language: string
  contact: { address: { city: string } }
  experience: Position[]
  education: Degree[]
  engagements: Engagement[]
  skills: { id: string; name: string }[]
  languages: { id: string; name: string }[]
  projects: Project[]
}

/** The entry with this id. A missing one is a mistake of the lists of this site, so it fails the build. */
export function byId<T extends { id: string }>(entries: readonly T[], id: string): T {
  const entry = entries.find((item) => item.id === id)
  if (!entry) throw new Error(`the CV copy has no entry ${id}`)
  return entry
}

/** The links of a project that have a known type, in the order of `linkTypes`. */
export function projectLinks({ links }: Pick<Project, 'links'>): { type: LinkType; url: string }[] {
  return linkTypes.flatMap((type) =>
    (links ?? []).filter((link) => link.type === type).map(({ url }) => ({ type, url })),
  )
}

/** The newest first, by the start. A date is `YYYY-MM`, so the text order is the order in time. */
export function newestFirst<T extends Period>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => b.start.localeCompare(a.start))
}

export function yearOf(date: string): number {
  return Number(date.slice(0, 4))
}

/** The first day of the month of a date `YYYY-MM`, at noon UTC, so no time zone moves it. */
export function monthOf(date: string): Date {
  return new Date(Date.UTC(yearOf(date), Number(date.slice(5, 7)) - 1, 1, 12))
}

// Landing pages published since the last CV import.
export function displayProject(project: Project): Project {
  const website = project.id === 'wishlist' ? 'https://my-wishes.de'
    : project.id === 'solobill' ? 'https://solobill.de' : undefined
  if (!website) return project
  return {
    ...project,
    name: project.id === 'wishlist' ? 'My Wishes' : project.name,
    links: [...(project.links ?? []).filter((link) => link.type !== 'website'), { type: 'website', url: website }],
  }
}
