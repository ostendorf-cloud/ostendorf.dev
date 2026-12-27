<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, displayProject } from '../../shared/cv'
import { projects } from '../../shared/layers'

const { t, locale } = useI18n()
const cv = useCv()
const items = computed(() => projects.map((id) => displayProject(byId(cv.value.projects, id))))
const base = useRuntimeConfig().app.baseURL
const mode = useColorMode()

function preview(id: string) {
  const language = ['ui', 'gitcd', 'cv'].includes(id) ? 'en-US' : locale.value
  return `${base}products/${id}-${language}-${mode.value === 'dark' ? 'dark' : 'light'}`
}
</script>

<template>
  <section id="products" class="frame section">
    <h2>{{ t('products.heading') }}</h2>
    <ul class="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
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
            :sizes="index < 3 ? '(min-width: 768px) 60vw, 100vw' : '(min-width: 1024px) 32vw, (min-width: 640px) 50vw, 100vw'"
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
  </section>
</template>
