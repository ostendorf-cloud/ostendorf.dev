// SPDX-License-Identifier: Apache-2.0

/** Load once when the reserved space approaches the viewport. */
export function useNearViewport(target: Readonly<Ref<Element | null>>) {
  const near = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    observer = new IntersectionObserver((entries, current) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        near.value = true
        current.disconnect()
      }
    }, { rootMargin: '320px' })
    observer.observe(target.value!)
  })
  onUnmounted(() => observer?.disconnect())
  return near
}
