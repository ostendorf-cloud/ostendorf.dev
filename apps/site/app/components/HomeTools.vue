<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { resolveTools } from '../../shared/tools'

const { t } = useI18n()
const cv = useCv()
const resolved = computed(() => resolveTools(cv.value.skills))
const linked = computed(() => resolved.value.filter((tool) => tool.logo))
const names = computed(() => resolved.value.filter((tool) => !tool.logo))
</script>

<template>
  <section id="tools" class="pt-16">
    <h3 class="mb-6 text-2xl font-semibold">{{ t('tools.heading') }}</h3>
    <ul class="grid gap-2 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
      <li v-for="tool in linked" :key="tool.skill"><ToolTile :tool="tool" /></li>
    </ul>
    <ul class="mt-6 grid grid-cols-2 gap-2 min-[390px]:grid-cols-3 lg:grid-cols-5">
      <li v-for="tool in names" :key="tool.skill"><ToolTile :tool="tool" /></li>
    </ul>
    <p class="mt-5 text-sm text-muted-foreground">{{ t('tools.trademarks') }}</p>
  </section>
</template>
