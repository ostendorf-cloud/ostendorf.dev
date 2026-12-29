// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/cv.de.json'
import en from '../../data/cv/cv.en.json'
import { isCvResponse, langOf, type Cv, type Lang } from '../../shared/cv'

const bundled: Record<Lang, Cv> = { de: de as Cv, en: en as Cv }
const liveCache = reactive<Partial<Record<Lang, Cv>>>({})
const inflight = new Map<Lang, Promise<void>>()

async function fetchCv(baseURL: string, lang: Lang): Promise<void> {
  if (liveCache[lang]) return
  const running = inflight.get(lang)
  if (running) return running
  const job = (async () => {
    try {
      const response = await fetch(`${baseURL}api/v1/cv?lang=${lang}`, {
        headers: { Accept: 'application/json' },
      })
      if (response.status !== 200) return
      const payload: unknown = await response.json()
      if (isCvResponse(payload)) {
        liveCache[lang] = payload
      }
    } catch {
      // Keep the bundled or previously cached data without surfacing an error.
    } finally {
      inflight.delete(lang)
    }
  })()
  inflight.set(lang, job)
  return job
}

// Returns bundled CV data synchronously and refreshes from the site API in memory on the client.
export function useCv() {
  const { locale } = useI18n()
  const baseURL = useRuntimeConfig().app.baseURL
  const lang = computed<Lang>(() => langOf(locale.value))

  if (import.meta.client) {
    onMounted(() => {
      void fetchCv(baseURL, lang.value)
    })
    watch(lang, (next) => {
      void fetchCv(baseURL, next)
    })
  }

  return computed<Cv>(() => (import.meta.client ? (liveCache[lang.value] ?? bundled[lang.value]) : bundled[lang.value]))
}
