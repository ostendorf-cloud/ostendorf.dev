<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { logoColor, type Tool } from '../../shared/tools'

// The logo on a square in the color of its brand, and the name beside it. The logo only decorates:
// the name says what the tile is.
defineProps<{ tool: Tool }>()
</script>

<template>
  <span class="tool-tile flex items-center gap-3 rounded-lg border bg-card p-3 pr-5 whitespace-nowrap">
    <svg v-if="tool.logo" viewBox="0 0 40 40" class="size-10 shrink-0" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="8" :fill="tool.logo.color" />
      <g class="tool-logo">
        <path transform="translate(8 8)" :d="tool.logo.path" :fill="logoColor(tool.logo.color)" />
      </g>
    </svg>
    <span class="flex h-10 items-center font-medium">{{ tool.name }}</span>
  </span>
</template>
