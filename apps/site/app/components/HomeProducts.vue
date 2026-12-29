<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, type Project } from '../../shared/cv'
import { previews, repositories } from '../../shared/layers'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { items: allProjects } = useProjects()
const selectProjects = (ids: readonly string[]): Project[] =>
  ids.flatMap((id) => {
    const project = byId(allProjects.value, id)
    return project ? [project] : []
  })
const items = computed(() => selectProjects(previews))
const textProjects = computed(() => selectProjects(repositories))
const base = useRuntimeConfig().app.baseURL
const mode = useColorMode()

function preview(id: string) {
  return `${base}products/${id}-${locale.value}-${mode.value === 'dark' ? 'dark' : 'light'}`
}
</script>

<template>
  <section id="products" class="frame section">
    <h2>{{ t('products.heading') }}</h2>
    <ul class="grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-4">
      <li
        v-for="(project, index) in items"
        :key="project.id"
        class="reveal min-w-0"
        :class="{ 'featured sm:col-span-full': index < 3 }"
      >
        <DeferredPicture class="screen rounded-2xl bg-muted p-4">
          <img
            :src="`${preview(project.id)}-480.webp`"
            :srcset="`${preview(project.id)}-480.webp 480w, ${preview(project.id)}-960.webp 960w`"
            :sizes="index < 3 ? '(min-width: 768px) 60vw, 100vw' : '(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw'"
            :alt="t(`products.items.${project.id}.alt`)"
            width="960"
            :height="index < 3 || project.id === 'calbridge' ? 600 : 613"
            loading="lazy"
            class="h-full w-full rounded-lg object-contain"
          />
        </DeferredPicture>
        <div class="mt-5">
          <h3 class="text-2xl font-semibold tracking-tight">{{ project.name }}</h3>
          <p class="mt-2 text-muted-foreground">{{ t(`products.items.${project.id}.line`) }}</p>
          <ProjectLinks :project="project" />
        </div>
      </li>
    </ul>
    <ul class="mt-12 divide-y border-y">
      <li v-for="project in textProjects" :key="project.id" class="grid items-center gap-1 py-4 sm:grid-cols-[6rem_1fr_auto] sm:gap-6">
        <h3 class="text-xl font-semibold">{{ project.name }}</h3>
        <p class="text-muted-foreground">{{ t(`products.items.${project.id}.line`) }}</p>
        <ProjectLinks class="sm:mt-0" :project="project" />
      </li>
    </ul>
    <UiButton as-child variant="outline" size="lg" class="mt-8">
      <NuxtLink :to="localePath('/projects')">{{ t('products.all') }}</NuxtLink>
    </UiButton>
  </section>
</template>
