<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { LayerId } from '../../shared/layers'

// Five isometric slabs, one for each layer, from top to bottom. Each slab and its label are a link
// to the section of the layer. The slab of the active section moves out and turns copper.
const props = defineProps<{ layers: { id: LayerId; name: string }[]; active: LayerId | null }>()
const { t } = useI18n()

// The distance from one slab to the next, in units of the view box.
const step = 92
const height = computed(() => props.layers.length * step + 8)
// The fill of the top face of each slab. Written out, so Tailwind finds the classes.
const fills = ['fill-(--slab-1)', 'fill-(--slab-2)', 'fill-(--slab-3)', 'fill-(--slab-4)', 'fill-(--slab-5)']
</script>

<template>
  <nav :aria-label="t('work.drawing')">
    <svg :viewBox="`0 0 420 ${height}`" class="mx-auto block h-auto w-full max-w-md">
      <a
        v-for="(layer, index) in layers"
        :key="layer.id"
        :href="`#layer-${layer.id}`"
        :aria-current="active === layer.id ? 'true' : undefined"
        class="layer-link"
      >
        <g :transform="`translate(20 ${index * step + 4})`">
          <g class="layer-slab">
            <polygon class="fill-(--slab-edge)" points="0,40 120,80 120,96 0,56" />
            <polygon class="fill-(--slab-edge)" points="240,40 120,80 120,96 240,56" />
            <polygon
              class="layer-top stroke-(--slab-edge)"
              :class="fills[index]"
              points="120,0 240,40 120,80 0,40"
            />
          </g>
          <text x="264" y="46" class="layer-label fill-foreground text-lg">{{ layer.name }}</text>
        </g>
      </a>
    </svg>
  </nav>
</template>
