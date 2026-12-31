// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/cv.de.json'
import en from '../../data/cv/cv.en.json'
import { isCvResponse, langOf, type Cv } from '../../shared/cv'

const useCvFeed = defineSiteFeed<Cv>('cv', { de, en }, isCvResponse)

/** The stations, degrees, engagements and skills in the current language. */
export function useCv() {
  const { data } = useCvFeed()
  const { locale } = useI18n()
  return computed(() => {
    const current = data.value
    if (current.technologies !== undefined) return current
    const pinned = langOf(locale.value) === 'de' ? de : en
    return {
      ...current,
      technology_groups: pinned.technology_groups,
      technologies: pinned.technologies,
      hosting_technology_ids: pinned.hosting_technology_ids,
      engagements: current.engagements.map((entry) => ({
        ...pinned.engagements.find(({ id }) => id === entry.id),
        ...entry,
      })),
    }
  })
}

interface PinnedDegree {
  id: string
  grade?: string
  thesis?: string
}

export function usePinnedEducation() {
  const { locale } = useI18n()
  return computed<readonly PinnedDegree[]>(() => (langOf(locale.value) === 'de' ? de : en).education)
}

const pinnedTechnologies = [...de.technologies, ...en.technologies]
const publishedLogos = new Set(pinnedTechnologies.flatMap(({ logo }) => logo ? [logo.light, logo.dark] : []))
const knownLogoSlots = new Set(pinnedTechnologies.flatMap(({ id, logo }) => logo ? [id] : []))

export function isPublishedLogo(digest: string): boolean {
  return publishedLogos.has(digest)
}

export function hasPinnedLogo(id: string): boolean {
  return knownLogoSlots.has(id)
}
