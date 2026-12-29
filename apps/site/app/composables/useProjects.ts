// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/projects.de.json'
import en from '../../data/cv/projects.en.json'
import { isProjectsResponse, langOf, type Lang, type ProjectsResponse } from '../../shared/cv'

const bundled: Record<Lang, ProjectsResponse> = {
  de: de as ProjectsResponse,
  en: en as ProjectsResponse,
}
const liveCache = reactive<Partial<Record<Lang, ProjectsResponse>>>({})
const inflight = new Map<Lang, Promise<void>>()

async function fetchProjects(baseURL: string, lang: Lang): Promise<void> {
  if (liveCache[lang]) return
  const running = inflight.get(lang)
  if (running) return running
  const job = (async () => {
    try {
      const response = await fetch(`${baseURL}api/v1/projects?lang=${lang}`, {
        headers: { Accept: 'application/json' },
      })
      if (response.status !== 200) return
      const payload: unknown = await response.json()
      if (isProjectsResponse(payload)) {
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

// Returns bundled project data synchronously and refreshes from the site API in memory on the client.
export function useProjects() {
  const { locale } = useI18n()
  const baseURL = useRuntimeConfig().app.baseURL
  const lang = computed<Lang>(() => langOf(locale.value))

  if (import.meta.client) {
    onMounted(() => {
      void fetchProjects(baseURL, lang.value)
    })
    watch(lang, (next) => {
      void fetchProjects(baseURL, next)
    })
  }

  const data = computed<ProjectsResponse>(() =>
    import.meta.client ? (liveCache[lang.value] ?? bundled[lang.value]) : bundled[lang.value],
  )
  const items = computed(() => data.value.items)
  const isLive = computed(() => import.meta.client && liveCache[lang.value] !== undefined)

  return { data, items, isLive }
}
