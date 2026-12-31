<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { engagements } from '../../shared/layers'

const { t } = useI18n()
const section = useTemplateRef<HTMLElement>('section')
const cv = useSectionCv(section)
const period = usePeriodLabel('year')
const order = new Map<string, number>(engagements.map((id, index) => [id, index]))
const results = computed(() => {
  const names = new Map(cv.value.technologies?.map(({ id, name }) => [id, name]))
  return cv.value.engagements
    .filter(({ short_title }) => short_title)
    .toSorted((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size))
    .map((entry) => ({
      ...entry,
      technologies: (entry.technology_ids ?? []).flatMap((id) => {
        const name = names.get(id)
        return name ? [name] : []
      }),
    }))
})
</script>

<template>
  <section id="work" ref="section" class="frame section">
    <p class="section-label">{{ t('nav.work') }}</p>
    <h2>{{ t('work.heading') }}</h2>
    <ul class="work-list" role="list">
      <li v-for="item in results" :key="item.id" class="home-panel">
        <EngagementMark :name="item.icon" class="service-icon work-icon" />
        <h3>{{ item.short_title }}</h3>
        <p v-if="item.short_text">{{ item.short_text }}</p>
        <ul v-if="item.technologies.length" class="flex flex-wrap gap-2" :aria-label="t('projects.card.technologies')">
          <li v-for="technology in item.technologies" :key="technology">
            <UiBadge variant="outline">{{ technology }}</UiBadge>
          </li>
        </ul>
        <p class="work-meta">
          {{ item.industry }}<template v-if="item.industry && item.start"> · </template>
          <template v-if="item.start">{{ period({ start: item.start, end: item.end }) }}</template>
        </p>
      </li>
    </ul>
  </section>
</template>
