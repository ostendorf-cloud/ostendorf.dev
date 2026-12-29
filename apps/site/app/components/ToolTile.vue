<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Tool } from '../../shared/tools'

const base = useRuntimeConfig().app.baseURL
defineProps<{ tool: Tool }>()
</script>

<template>
  <a :href="tool.home" class="tool-tile flex h-full items-center gap-4 rounded-xl border bg-card p-4 text-card-foreground">
    <span
      v-if="tool.icon"
      aria-hidden="true"
      class="tool-icon size-6 shrink-0"
      :style="{ '--icon': `url('${base}logos/${tool.icon}')` }"
    />
    {{ tool.name }}
  </a>
</template>
