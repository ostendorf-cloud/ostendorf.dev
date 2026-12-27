<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Tool } from '../../shared/tools'

// The official logo in its own colors on a white square, so it reads in both themes, and the name
// beside it. The logo only decorates: the name says what the tile is. A tile with a logo is a link to
// the project.
const base = useRuntimeConfig().app.baseURL
defineProps<{ tool: Tool }>()
</script>

<template>
  <component
    :is="tool.logo ? 'a' : 'span'"
    :href="tool.logo?.home"
    :class="{ 'tool-tile flex whitespace-nowrap items-center gap-3 rounded-lg border bg-card p-2': tool.logo }"
  >
    <span v-if="tool.logo" class="tool-logo flex h-10 min-w-10 shrink-0 items-center justify-center rounded-md px-1">
      <DeferredPicture>
        <img :src="base + tool.logo.src.slice(1)" loading="lazy" alt="" class="size-8 object-contain" />
      </DeferredPicture>
    </span>
    <span class="font-medium">{{ tool.name }}</span>
  </component>
</template>
