<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { resolveTools } from '../../shared/tools'

const { t } = useI18n()
const cv = useCv()
const resolved = computed(() => resolveTools(cv.value.skills))
const near = useNearViewport(useTemplateRef('section'))
</script>

<template>
  <section id="tools" ref="section" class="frame section" :class="{ 'tools-near': near }">
    <h2>{{ t('tools.heading') }}</h2>
    <ul class="grid gap-4 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
      <li v-for="tool in resolved" :key="tool.skill"><ToolTile :tool="tool" /></li>
    </ul>
    <p class="mt-5 text-sm text-muted-foreground">{{ t('tools.trademarks') }}</p>
  </section>
</template>
