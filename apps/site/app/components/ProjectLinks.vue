<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { projectLinks, type Project } from '../../shared/cv'

// The links of a project. Each one names the project to a screen reader.
const props = defineProps<{ project: Project }>()
const { t } = useI18n()

const links = computed(() => projectLinks(props.project))
</script>

<template>
  <ul v-if="links.length > 0" class="mt-3 flex text-primary flex-wrap gap-x-5 text-sm">
    <li v-for="link in links" :key="`${link.type} ${link.url}`">
      <a
        class="inline-block rounded-sm py-1 font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        :href="link.url"
        rel="noopener noreferrer"
        >{{ t(`work.links.${link.type}`) }}<span class="sr-only">: {{ project.name }}</span></a
      >
    </li>
  </ul>
</template>
