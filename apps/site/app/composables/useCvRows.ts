// SPDX-License-Identifier: Apache-2.0
import type { Ref } from 'vue'

export function useCvRows<T>(incoming: Ref<T[]>, list: Ref<HTMLElement | null>) {
  const displayed = shallowRef(incoming.value)
  const { locale } = useI18n()

  if (import.meta.client) {
    let first = 0
    let last = 0

    function updateOutsideViewport(hasScrolled = false) {
      if (displayed.value === incoming.value || !list.value) return
      const { children } = list.value
      const start = children[first]?.getBoundingClientRect().top ?? list.value.getBoundingClientRect().bottom
      const end = children[Math.max(first, last - 1)]?.getBoundingClientRect().bottom ?? start
      // Rows inserted above the viewport can move content farther down the list.
      // Wait for scrolling so the browser can anchor that content in view.
      if (start >= window.innerHeight || (hasScrolled && end <= 0)) displayed.value = incoming.value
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
    watch(locale, () => { displayed.value = incoming.value }, { flush: 'post' })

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
