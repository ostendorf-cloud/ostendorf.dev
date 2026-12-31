// SPDX-License-Identifier: Apache-2.0

import { langOf, type Lang } from '../../shared/cv'

/**
 * One feed of the API of this site, with the data of the build as its start. A page shows the build
 * data at once, asks for fresh data after mounting and after a change of language, and keeps what it
 * shows when the answer is missing or has another shape. The answers stay in memory for the visit.
 */
export function defineSiteFeed<T extends object>(
  name: string,
  bundled: Record<Lang, T>,
  isValid: (value: unknown) => value is T,
) {
  const fresh = shallowReactive<Partial<Record<Lang, T>>>({})
  const running = new Set<Lang>()

  async function refresh(baseURL: string, lang: Lang) {
    if (fresh[lang] || running.has(lang)) return
    running.add(lang)
    try {
      const response = await fetch(`${baseURL}api/v1/${name}?lang=${lang}`, {
        headers: { Accept: 'application/json' },
      })
      if (response.status !== 200) {
        await response.body?.cancel()
        return
      }
      const answer: unknown = await response.json()
      if (isValid(answer)) fresh[lang] = answer
    } catch {
      // The page is complete without the answer.
    } finally {
      running.delete(lang)
    }
  }

  return function useSiteFeed() {
    const { locale } = useI18n()
    const baseURL = useRuntimeConfig().app.baseURL
    const lang = computed(() => langOf(locale.value))

    onMounted(() => refresh(baseURL, lang.value))
    if (import.meta.client) watch(lang, (next) => refresh(baseURL, next))

    return {
      data: computed(() => fresh[lang.value] ?? bundled[lang.value]),
      isFresh: computed(() => fresh[lang.value] !== undefined),
    }
  }
}
