<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { toolRows } from '../../shared/tools'

const { t } = useI18n()
const tools = toolRows.flat()
</script>

<template>
  <section id="tools" class="pt-16">
    <h3 class="mb-6 text-2xl font-semibold">{{ t('tools.heading') }}</h3>
    <ul class="flex flex-wrap gap-2">
      <li v-for="tool in tools" :key="tool.skill"><ToolTile :tool="tool" /></li>
    </ul>
    <p class="mt-5 text-sm text-muted-foreground">{{ t('tools.trademarks') }}</p>
  </section>
</template>
