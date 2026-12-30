<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { Receipt, Wallet, Workflow } from '@lucide/vue'
import { byId } from '../../shared/cv'
import { previews } from '../../shared/layers'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { items: allProjects } = useProjects()
const productIcons = { windkraft: Workflow, cashflut: Wallet, solobill: Receipt }
const items = computed(() => previews.flatMap((id) => {
  const project = byId(allProjects.value, id)
  return project ? [{ ...project, icon: productIcons[id] }] : []
}))
const base = useRuntimeConfig().app.baseURL
const mode = useColorMode()

function preview(id: string) {
  return `${base}products/${id}-${locale.value}-${mode.value === 'dark' ? 'dark' : 'light'}`
}
</script>

<template>
  <section id="products" class="home-band">
    <div class="frame section">
      <p class="section-label">{{ t('products.label') }}</p>
      <h2>{{ t('products.heading') }}</h2>
      <ul class="home-products" role="list">
        <li v-for="project in items" :key="project.id" class="home-product home-panel" :data-product="project.id">
          <div class="home-product-copy">
            <h3><component :is="project.icon" aria-hidden="true" />{{ project.name }}</h3>
            <p>{{ t(`products.items.${project.id}.line`) }}</p>
            <ProjectLinks :project="project" />
          </div>
          <DeferredPicture class="product-preview">
            <img
              :src="`${preview(project.id)}-480.webp`"
              :srcset="`${preview(project.id)}-480.webp 480w, ${preview(project.id)}-960.webp 960w`"
              sizes="(min-width: 88rem) 25rem, (min-width: 54rem) 30vw, 91vw"
              :alt="t(`products.items.${project.id}.alt`)"
              width="960"
              height="600"
              loading="lazy"
            />
          </DeferredPicture>
        </li>
      </ul>
      <div class="all-projects">
        <UiButton as-child variant="outline" size="lg">
          <NuxtLink :to="localePath('/projects')">{{ t('products.all') }}</NuxtLink>
        </UiButton>
      </div>
    </div>
  </section>
</template>
