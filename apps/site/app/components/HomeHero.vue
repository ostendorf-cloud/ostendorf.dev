<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { stackLayers, tools } from '../../shared/tools'

const { t, n } = useI18n()
const cv = useCv()
const { items } = useProjects()
const base = useRuntimeConfig().app.baseURL
const toolsCount = stackLayers.reduce((count, layer) => count + tools[layer].tiles.length + tools[layer].also.length, 0)
const facts = computed(() => [
  { label: t('hero.clients'), count: cv.value.engagements.length },
  { label: t('hero.projects'), count: items.value.length },
  { label: t('hero.tools'), count: toolsCount },
])
const progress = ref(1)
let frame = 0
let motion: MediaQueryList | undefined

function finish() {
  cancelAnimationFrame(frame)
  progress.value = 1
}

onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', finish)
  if (motion.matches) return
  const start = performance.now()
  function tick(now: number) {
    const elapsed = Math.min(1, (now - start) / 850)
    progress.value = 1 - (1 - elapsed) ** 3
    if (elapsed < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})

onUnmounted(() => {
  motion?.removeEventListener('change', finish)
  cancelAnimationFrame(frame)
})
</script>

<template>
  <section class="server-hero">
    <picture class="server-background" aria-hidden="true">
      <source media="(max-width: 40rem)" :srcset="`${base}server-room-600.webp`" />
      <img :src="`${base}server-room-1600.webp`" width="1600" height="936" alt="" fetchpriority="high" />
    </picture>
    <ServerRackLights />
    <div class="frame server-scene">
      <div class="server-intro">
        <p class="server-tagline">{{ t('hero.tagline') }}</p>
        <h1>{{ t('hero.heading') }}</h1>
        <p class="server-lead">{{ t('hero.intro') }}</p>
        <div class="home-actions">
          <UiButton as-child size="lg">
            <a href="#contact">{{ t('hero.cta') }}</a>
          </UiButton>
          <UiButton as-child variant="outline" size="lg">
            <a href="#services">{{ t('hero.services') }}</a>
          </UiButton>
        </div>
      </div>
      <dl class="server-facts">
        <div v-for="fact in facts" :key="fact.label">
          <dt>{{ fact.label }}</dt>
          <dd>
            <span class="sr-only">{{ n(fact.count) }}+</span>
            <span aria-hidden="true">{{ n(Math.floor(fact.count * progress)) }}+</span>
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>
