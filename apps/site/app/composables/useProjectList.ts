// SPDX-License-Identifier: Apache-2.0

import {
  defaultProjectQuery,
  computeFacets,
  filterProjects,
  keepOrder,
  parseProjectQuery,
  serializeProjectQuery,
  sortProjects,
  toggleValue,
  type FacetGroup,
  type ProjectSort,
} from '../../shared/projects'

// Browsers limit how often a page may change its address, so typing writes it after a pause.
const typingPause = 250

/**
 * The state of the project list. The address holds the search, the filters and the sort: a choice
 * adds a step to the history, typing replaces the current one. The prerendered page does not know
 * the address, so it is read after mounting.
 */
export function useProjectList() {
  const { locale } = useI18n()
  const { items, releasesKnown } = useProjects()
  const route = useRoute()
  const router = useRouter()

  const query = ref(defaultProjectQuery())
  // Fresh data changes the cards in place. The order follows the data of the last action.
  const ordered = shallowRef(items.value)

  const projects = computed(() =>
    keepOrder(
      filterProjects(items.value, query.value),
      sortProjects(ordered.value, query.value.sort, locale.value).map((project) => project.id),
      (project) => project.id,
    ),
  )
  const facets = computed(() => computeFacets(items.value, query.value, locale.value, ordered.value))

  let typing: ReturnType<typeof setTimeout> | undefined
  let writing = false

  async function write(mode: 'push' | 'replace') {
    clearTimeout(typing)
    typing = undefined
    writing = true
    try {
      await router[mode]({ query: serializeProjectQuery(query.value) })
    } finally {
      writing = false
    }
  }

  function read(raw = router.currentRoute.value.query) {
    query.value = parseProjectQuery(raw, items.value)
  }

  async function choose(change: () => void) {
    // The step before this one keeps the text that was typed.
    if (typing !== undefined) await write('replace')
    change()
    ordered.value = items.value
    await write('push')
  }

  function search(text: string) {
    if (text === query.value.q) return
    query.value.q = text
    ordered.value = items.value
    clearTimeout(typing)
    typing = setTimeout(() => void write('replace'), typingPause)
  }

  const toggle = (group: FacetGroup, value: string) =>
    choose(() => {
      query.value[group] = toggleValue(query.value[group], value)
    })
  const sortBy = (sort: ProjectSort) =>
    choose(() => {
      query.value.sort = sort
    })
  const reset = () =>
    choose(() => {
      query.value = { ...defaultProjectQuery(), sort: query.value.sort }
    })

  if (import.meta.client) {
    const { path } = route
    // The back button, the forward button and a link to this page with another selection.
    const stop = router.afterEach((to, _from, failure) => {
      if (failure || writing || to.path !== path) return
      clearTimeout(typing)
      typing = undefined
      ordered.value = items.value
      read(to.query)
    })
    onScopeDispose(() => {
      stop()
      clearTimeout(typing)
    })
    // A shared address can name a value that only the fresh data has.
    watch(items, () => {
      if (typing === undefined) read()
    })
    if (useNuxtApp().isHydrating) onMounted(() => read())
    else read(route.query)
  }

  return { query, projects, facets, releasesKnown, search, toggle, sortBy, reset }
}
