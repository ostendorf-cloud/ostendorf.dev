// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/cv.de.json'
import en from '../../data/cv/cv.en.json'
import { isCvResponse, langOf, type Cv } from '../../shared/cv'

const useCvFeed = defineSiteFeed<Cv>('cv', { de, en }, isCvResponse)

/** The stations, degrees, engagements and skills in the current language. */
export function useCv() {
  return useCvFeed().data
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
