<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Tool } from '../../shared/tools'

// The official logo in its own colors on a white square, so it reads in both themes, and the name
// beside it. The logo only decorates: the name says what the tile is. A tile with a logo is a link to
// the project, the one of the second copy of a row is left out of the tab order.
defineProps<{ tool: Tool; copy?: boolean }>()
</script>

<template>
  <component
    :is="tool.logo ? 'a' : 'span'"
    :href="tool.logo?.home"
    :tabindex="tool.logo && copy ? -1 : undefined"
    class="tool-tile flex items-center gap-3 rounded-lg border bg-card p-3 pr-5 whitespace-nowrap"
  >
    <span v-if="tool.logo" class="tool-logo flex h-10 min-w-10 shrink-0 items-center justify-center rounded-md px-1">
      <img :src="tool.logo.src" alt="" class="h-8 w-auto" />
    </span>
    <span class="flex h-10 items-center font-medium">{{ tool.name }}</span>
  </component>
</template>
