// SPDX-License-Identifier: Apache-2.0

import { langOf, type Lang } from '../../shared/cv'
import { apiBase } from '../../shared/settings'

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

  async function refresh(base: string, lang: Lang) {
    if (fresh[lang] || running.has(lang)) return
    running.add(lang)
    try {
      const response = await fetch(`${base}/v1/${name}?lang=${lang}`, {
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
    const base = apiBase(useSiteSettings(), useRuntimeConfig().app.baseURL)
    const lang = computed(() => langOf(locale.value))

    onMounted(() => refresh(base, lang.value))
    if (import.meta.client) watch(lang, (next) => refresh(base, next))

    return {
      data: computed(() => fresh[lang.value] ?? bundled[lang.value]),
      isFresh: computed(() => fresh[lang.value] !== undefined),
    }
  }
}
