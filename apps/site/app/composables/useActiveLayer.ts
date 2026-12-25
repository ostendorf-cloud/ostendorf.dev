// SPDX-License-Identifier: Apache-2.0

import type { LayerId } from '../../shared/layers'

// The layer whose section crosses a thin band in the upper third of the window. Between the
// sections the last one stays. Above the first section there is none.
export function useActiveLayer(ids: readonly LayerId[]) {
  const active = ref<LayerId | null>(null)
  const observers: IntersectionObserver[] = []

  onMounted(() => {
    const visible = new Set<string>()
    const band = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const first = ids.find((id) => visible.has(`layer-${id}`))
        if (first) active.value = first
      },
      { rootMargin: '-30% 0px -69% 0px' },
    )
    // A jump from below all sections to the top changes none of them for the band. So a second
    // observer watches everything from far above the window down to the band: the first section
    // leaves this area only when the band is above it.
    const reached = new IntersectionObserver(
      (entries) => {
        if (!entries.at(-1)?.isIntersecting) active.value = null
      },
      { rootMargin: '100000px 0px -69% 0px' },
    )
    observers.push(band, reached)
    for (const id of ids) {
      const section = document.getElementById(`layer-${id}`)
      if (!section) continue
      band.observe(section)
      if (id === ids[0]) reached.observe(section)
    }
  })
  onBeforeUnmount(() => observers.forEach((observer) => observer.disconnect()))

  return active
}
