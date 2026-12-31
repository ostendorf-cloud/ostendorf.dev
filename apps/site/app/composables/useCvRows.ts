// SPDX-License-Identifier: Apache-2.0
import type { Ref } from 'vue'

function hasVisibleParallelColumns(grid: HTMLElement | null) {
  const jobs = grid?.firstElementChild?.getBoundingClientRect()
  const sidebar = grid?.lastElementChild?.getBoundingClientRect()
  return jobs && sidebar
    && (jobs.right <= sidebar.left || sidebar.right <= jobs.left)
    && jobs.bottom > 0 && jobs.top < window.innerHeight
    && sidebar.bottom > 0 && sidebar.top < window.innerHeight
}

export function useCvRows<T>(incoming: Ref<T[]>, list: Ref<HTMLElement | null>, grid: Ref<HTMLElement | null>) {
  const displayed = shallowRef(incoming.value)
  const { locale } = useI18n()

  if (import.meta.client) {
    let first = 0
    let last = 0
    let retainedSpace = 0
    let retainedAt = 0
    let listStart = 0
    let applying = false

    function restoreSpacing(element: HTMLElement) {
      if (!retainedSpace) return
      const progress = Math.max(0, Math.min(1, (window.scrollY - listStart) / (retainedAt - listStart)))
      if (progress === 0) retainedSpace = 0
      element.style.marginBlockStart = retainedSpace ? `${retainedSpace * progress}px` : ''
    }

    async function refreshAtBottom(element: HTMLElement) {
      const bottom = element.getBoundingClientRect().bottom
      listStart = element.getBoundingClientRect().top + window.scrollY
      retainedAt = window.scrollY
      applying = true
      displayed.value = incoming.value
      await nextTick()
      applying = false
      if (list.value !== element) return
      // Keep the unchanged suffix and the rest of the page in place. Give the
      // updated prefix its space back on the way up, before reaching the list.
      retainedSpace = bottom - element.getBoundingClientRect().bottom
      restoreSpacing(element)
    }

    function updateOutsideViewport(hasScrolled = false) {
      const element = list.value
      if (!element || applying) return
      restoreSpacing(element)
      if (displayed.value === incoming.value) return
      const { children } = element
      const start = children[first]?.getBoundingClientRect().top ?? element.getBoundingClientRect().bottom
      const end = children[Math.max(first, last - 1)]?.getBoundingClientRect().bottom ?? start
      // Scroll anchoring cannot compensate for a change in just one of two visible columns.
      if (start >= window.innerHeight || (hasScrolled && end <= 0 && !hasVisibleParallelColumns(grid.value))) {
        displayed.value = incoming.value
      } else if (hasScrolled && end <= 0 && !retainedSpace
        && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
        && element.getBoundingClientRect().top < 0) {
        void refreshAtBottom(element)
      }
    }

    const onScroll = () => updateOutsideViewport(true)
    const onResize = () => updateOutsideViewport()

    watch(incoming, (next) => {
      // Keep the common prefix and suffix out of the visibility check so a single
      // changed row can refresh even while another part of the list is on screen.
      const before = displayed.value.map((row) => JSON.stringify(row))
      const after = next.map((row) => JSON.stringify(row))
      first = 0
      while (first < before.length && before[first] === after[first]) first++
      let suffix = 0
      while (suffix < Math.min(before.length, after.length) - first
        && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++
      last = before.length - suffix
      if (first === before.length && first === after.length) displayed.value = next
      else updateOutsideViewport()
    }, { flush: 'post' })
    watch(locale, () => {
      retainedSpace = 0
      list.value?.style.removeProperty('margin-block-start')
      displayed.value = incoming.value
    }, { flush: 'post' })

    onMounted(() => {
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', onResize)
      updateOutsideViewport()
    })
    onUnmounted(() => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    })
  }

  return displayed
}
