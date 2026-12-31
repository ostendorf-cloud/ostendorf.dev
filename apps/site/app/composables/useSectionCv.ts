// SPDX-License-Identifier: Apache-2.0

import type { Ref } from 'vue'

export function useSectionCv(section: Ref<HTMLElement | null>) {
  const incoming = useCv()
  const displayed = shallowRef(incoming.value)
  const { locale } = useI18n()

  if (import.meta.client) {
    // Keep the content being read in place while the feed adds or replaces rows.
    function updateOutsideViewport() {
      const bounds = section.value?.getBoundingClientRect()
      if (!bounds || bounds.top >= window.innerHeight || bounds.bottom <= 0) {
        displayed.value = incoming.value
      }
    }

    watch(incoming, updateOutsideViewport, { flush: 'post' })
    watch(locale, () => { displayed.value = incoming.value }, { flush: 'post' })

    let observer: IntersectionObserver | undefined
    onMounted(() => {
      if (!section.value) return
      observer = new IntersectionObserver(updateOutsideViewport)
      observer.observe(section.value)
    })
    onUnmounted(() => observer?.disconnect())
  }

  return displayed
}
