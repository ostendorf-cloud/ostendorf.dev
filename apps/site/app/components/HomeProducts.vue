<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId } from '../../shared/cv'
import { previews } from '../../shared/layers'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { items: allProjects } = useProjects()
const items = computed(() => previews.flatMap((id) => {
  const project = byId(allProjects.value, id)
  return project ? [project] : []
}))
const base = useRuntimeConfig().app.baseURL
const mode = useColorMode()

function preview(id: string) {
  return `${base}products/${id}-${locale.value}-${mode.value === 'dark' ? 'dark' : 'light'}`
}
</script>

<template>
  <section id="products" class="frame section border-t">
    <h2>{{ t('products.heading') }}</h2>
    <ul class="divide-y border-y" role="list">
      <li v-for="project in items" :key="project.id" class="home-product">
        <DeferredPicture class="product-preview">
          <img
            :src="`${preview(project.id)}-480.webp`"
            :srcset="`${preview(project.id)}-480.webp 480w, ${preview(project.id)}-960.webp 960w`"
            sizes="(min-width: 64rem) 32rem, (min-width: 48rem) 44vw, 91vw"
            :alt="t(`products.items.${project.id}.alt`)"
            width="960"
            height="600"
            loading="lazy"
          />
        </DeferredPicture>
        <div>
          <h3 class="text-2xl font-semibold tracking-tight sm:text-3xl">{{ project.name }}</h3>
          <p class="mt-2 text-muted-foreground">{{ t(`products.items.${project.id}.line`) }}</p>
          <ProjectLinks :project="project" />
        </div>
      </li>
    </ul>
    <UiButton as-child variant="outline" size="lg" class="mt-8">
      <NuxtLink :to="localePath('/projects')">{{ t('products.all') }}</NuxtLink>
    </UiButton>
  </section>
</template>
