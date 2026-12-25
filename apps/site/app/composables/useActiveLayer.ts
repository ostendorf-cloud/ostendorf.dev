// SPDX-License-Identifier: Apache-2.0

import type { LayerId } from '../../shared/layers'

// The layer whose section crosses a thin band in the upper third of the window. Between the
// sections the last one stays. Above the first section there is none.
export function useActiveLayer(ids: readonly LayerId[]) {
  const active = ref<LayerId | null>(null)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    const visible = new Set<string>()
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const first = ids.find((id) => visible.has(`layer-${id}`))
        if (first) active.value = first
        // The window is above the first section again.
        else if (entries.some((e) => e.target.id === `layer-${ids[0]}` && e.boundingClientRect.top > 0))
          active.value = null
      },
      { rootMargin: '-30% 0px -69% 0px' },
    )
    for (const id of ids) {
      const section = document.getElementById(`layer-${id}`)
      if (section) observer.observe(section)
    }
  })
  onBeforeUnmount(() => observer?.disconnect())

  return active
}
