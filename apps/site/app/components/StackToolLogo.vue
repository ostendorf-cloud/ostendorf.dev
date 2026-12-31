<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Technology } from '../../shared/cv'
import { hasPinnedLogo, isPublishedLogo } from '../composables/useCv'

const props = defineProps<{ tool: Technology }>()
const base = useRuntimeConfig().app.baseURL
const logo = computed(() => {
  const asset = props.tool.logo
  if (!asset || !isPublishedLogo(asset.light) || !isPublishedLogo(asset.dark)) return
  return asset
})
</script>

<template>
  <span v-if="!logo && hasPinnedLogo(tool.id)" class="stack-logo-slot" aria-hidden="true" />
  <img
    v-if="logo"
    :src="`${base}logos/${logo.light}.png`"
    :class="{ 'stack-logo-light': logo.light !== logo.dark }"
    alt=""
    width="24"
    height="24"
    loading="lazy"
  />
  <img
    v-if="logo && logo.light !== logo.dark"
    :src="`${base}logos/${logo.dark}.png`"
    class="stack-logo-dark"
    alt=""
    width="24"
    height="24"
    loading="lazy"
  />
</template>
