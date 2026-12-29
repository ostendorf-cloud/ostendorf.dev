// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/cv.de.json'
import en from '../../data/cv/cv.en.json'
import { isCvResponse, type Cv } from '../../shared/cv'

const useCvFeed = defineSiteFeed<Cv>('cv', { de, en }, isCvResponse)

/** The stations, degrees, engagements and skills in the current language. */
export function useCv() {
  return useCvFeed().data
}
