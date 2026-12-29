<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { id, name } = defineProps<{ id: string; name: string }>()
const { t, locale } = useI18n()
const base = useRuntimeConfig().app.baseURL
const path = computed(() => `products/${id}-${locale.value}`)
const alt = computed(() => t(`products.items.${id}.alt`))
</script>

<template>
  <DeferredPicture class="aspect-[8/5] rounded-sm border">
    <template #expanded>
      <LazyCustomExpandablePicture
        :preview-src="`${path}-light-480.webp`"
        :preview-dark-src="`${path}-dark-480.webp`"
        :full-src="`${path}-light-960.webp`"
        :full-dark-src="`${path}-dark-960.webp`"
        :alt="alt"
        :open-label="t('products.open', { name })"
        :close-label="t('products.close')"
        :width="480"
        :height="300"
      />
    </template>
    <source media="(prefers-color-scheme: dark)" :srcset="`${base}${path}-dark-480.webp`" />
    <img :src="`${base}${path}-light-480.webp`" :alt="alt" width="480" height="300" class="w-full" />
  </DeferredPicture>
</template>
