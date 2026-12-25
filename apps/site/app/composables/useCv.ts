// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/cv.de.json'
import en from '../../data/cv/cv.en.json'
import type { Cv } from '../../shared/cv'

// The one place where components get CV texts, in the current language.
export function useCv() {
  const { locale } = useI18n()
  return computed<Cv>(() => (locale.value === 'de-DE' ? de : en))
}
