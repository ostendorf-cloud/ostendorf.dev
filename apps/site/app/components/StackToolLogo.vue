<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Tool } from '../../shared/tools'

defineProps<{ tool: Tool }>()
const base = useRuntimeConfig().app.baseURL
</script>

<template>
  <img
    v-if="tool.logo"
    :src="`${base}logos/${tool.logo}`"
    :class="{ 'stack-logo-light': tool.darkLogo, 'stack-logo-monochrome': tool.monochromeLogo }"
    alt=""
    width="24"
    height="24"
    loading="lazy"
  />
  <img
    v-if="tool.darkLogo"
    :src="`${base}logos/${tool.darkLogo}`"
    class="stack-logo-dark"
    alt=""
    width="24"
    height="24"
    loading="lazy"
  />
</template>
