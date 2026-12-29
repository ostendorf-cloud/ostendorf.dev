<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, type Project } from '../../shared/cv'
import { previews } from '../../shared/layers'

const { t } = useI18n()
const localePath = useLocalePath()
const { items: allProjects, releasesKnown } = useProjects()
const selectProjects = (ids: readonly string[]): Project[] =>
  ids.flatMap((id) => {
    const project = byId(allProjects.value, id)
    return project ? [project] : []
  })
const items = computed(() => selectProjects(previews))
</script>

<template>
  <section id="products" class="frame section">
    <h2>{{ t('products.heading') }}</h2>
    <ul class="grid gap-4 md:grid-cols-3">
      <li v-for="project in items" :key="project.id" class="reveal min-w-0">
        <ProjectCard compact :project="project" :releases-known="releasesKnown" />
      </li>
    </ul>
    <NuxtLink :to="localePath('/projects')" class="mt-8 inline-block text-primary underline underline-offset-4">
      {{ t('products.all', { count: allProjects.length }) }}
    </NuxtLink>
  </section>
</template>
