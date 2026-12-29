<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { deck, stackDrawings } from '../../shared/stack-drawing'
import { resolveTools, stackLayers } from '../../shared/tools'

const { t } = useI18n()
const cv = useCv()
const layers = computed(() => {
  const tools = resolveTools(cv.value.skills)
  return stackLayers.map((id) => ({ id, tools: tools.filter((tool) => tool.layer === id) }))
})
const steps = useTemplateRef('steps')
const active = ref<number | 'all' | null>(null)
let frame = 0
let motion: MediaQueryList | undefined

function update() {
  const threshold = window.innerHeight * (window.matchMedia('(min-width: 54rem)').matches ? 0.55 : 0.72)
  const positions = Array.from(steps.value?.children ?? [], (step) => step.getBoundingClientRect().top)
  const current = positions.findLastIndex((top) => top < threshold)
  const last = positions.at(-1)
  active.value = last !== undefined && last < threshold - window.innerHeight * 0.3 ? 'all' : current
}

function schedule() {
  if (frame !== 0 || !motion?.matches) return
  frame = window.requestAnimationFrame(() => {
    frame = 0
    update()
  })
}

function updateMotion() {
  if (motion?.matches) schedule()
  else {
    window.cancelAnimationFrame(frame)
    frame = 0
    active.value = null
  }
}

function offset(index: number) {
  if (active.value === null) return 360 - index * 106
  if (active.value === 'all') return 368 - index * 118
  if (active.value === -1) return 340 - index * 74
  return 360 - index * 104 + (index < active.value ? 14 : index > active.value ? -34 : 0)
}

onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
  motion.addEventListener('change', updateMotion)
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  updateMotion()
})

onUnmounted(() => {
  motion?.removeEventListener('change', updateMotion)
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  window.cancelAnimationFrame(frame)
})
</script>

<template>
  <section id="stack" class="frame section">
    <h2>{{ t('stack.heading') }}</h2>
    <div class="stack-stage">
      <figure class="stack-figure" aria-hidden="true">
        <svg viewBox="-217 -28 554 658" focusable="false">
          <path class="stack-pipe" d="M0 -12V520" :data-flowing="active === 'all' ? '' : undefined" />
          <g
            v-for="(layer, index) in layers"
            :key="layer.id"
            class="stack-deck"
            :data-selected="active === index || active === null || active === 'all' ? '' : undefined"
            :style="{ transform: `translateY(${offset(index)}px)` }"
          >
            <path v-for="path in deck" :key="path.face" :d="path.d" :data-face="path.face" />
            <path
              v-for="path in stackDrawings[layer.id]"
              :key="path.d"
              :d="path.d"
              :transform="'transform' in path ? path.transform : undefined"
              :data-face="path.face"
            />
            <text x="192" y="146" font-size="22" :opacity="active === -1 ? 0 : 1">{{ t(`stack.layers.${layer.id}.title`) }}</text>
          </g>
          <path
            class="stack-pipe"
            d="M-208 88V490M208 88V490"
            :data-flowing="active === 'all' ? '' : undefined"
          />
        </svg>
      </figure>
      <ol ref="steps" class="stack-steps" role="list">
        <li v-for="layer in layers" :key="layer.id" class="stack-step">
          <h3>{{ t(`stack.layers.${layer.id}.title`) }}</h3>
          <p>{{ t(`stack.layers.${layer.id}.description`) }}</p>
          <ul v-if="layer.tools.length" class="stack-tools" role="list">
            <li v-for="tool in layer.tools" :key="tool.skill">
              <a :href="tool.home" rel="noopener noreferrer">
                <svg v-if="tool.mark" :viewBox="tool.mark.viewBox" aria-hidden="true" focusable="false">
                  <path v-for="path in tool.mark.paths" :key="path" :d="path" />
                </svg>
                {{ tool.name }}
              </a>
            </li>
          </ul>
        </li>
      </ol>
    </div>
    <p class="mt-6 text-sm text-muted-foreground">{{ t('stack.trademarks') }}</p>
  </section>
</template>
