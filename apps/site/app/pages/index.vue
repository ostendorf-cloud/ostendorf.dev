<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
usePageHead('', 'meta.title', 'meta.description')

const home = useTemplateRef('home')
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  observer = new IntersectionObserver((entries, current) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.classList.add('arrived')
      current.unobserve(entry.target)
    }
  })
  for (const item of home.value!.querySelectorAll('.reveal')) observer.observe(item)
})
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div ref="home">
    <HomeHero />
    <HomeWork />
    <HomeProducts />
    <HomeTools />
    <HomeHistory />
    <HomeContact />
  </div>
</template>
