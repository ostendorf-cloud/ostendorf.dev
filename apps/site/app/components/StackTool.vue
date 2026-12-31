<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Technology } from '../../shared/cv'

defineProps<{ tool: Technology }>()
const { t } = useI18n()
</script>

<template>
  <component :is="tool.homepage ? 'a' : 'span'" class="stack-tool" :href="tool.homepage" :rel="tool.homepage ? 'noopener noreferrer' : undefined">
    <StackToolLogo :tool="tool" />
    {{ tool.name }}<span v-if="tool.name === 'Go'" class="sr-only">, {{ t('stack.goDescription') }}</span>
  </component>
</template>
