<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// Native lazy loading can fetch several screens ahead. Keep the original img as the
// fallback when scripting is disabled, and wait for the theme before fetching a preview.
const picture = useTemplateRef('picture')
const near = ref(false)
let observer: IntersectionObserver | undefined

onMounted(() => {
  observer = new IntersectionObserver((entries, current) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      near.value = true
      current.disconnect()
    }
  }, { rootMargin: '320px' })
  observer.observe(picture.value!)
})
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <picture ref="picture" class="block">
    <source
      v-if="!near"
      media="(scripting: enabled)"
      srcset="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
    />
    <slot />
  </picture>
</template>
