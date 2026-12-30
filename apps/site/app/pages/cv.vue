<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId } from '../../shared/cv'
import { experienceEngagements } from '../../shared/layers'
import { stackLayers, tools } from '../../shared/tools'

const { t, n } = useI18n()
const localePath = useLocalePath()
const cv = useCv()
const { positions, education } = useCareer()
const pinnedEducation = usePinnedEducation()
const degrees = computed(() => education.value.map((entry) => {
  const pinned = byId(pinnedEducation.value, entry.id)
  const grade = Number(pinned?.grade?.replace(',', '.') ?? Number.NaN)
  return {
    ...entry,
    grade: Number.isFinite(grade) ? grade : undefined,
    thesis: pinned?.thesis,
    thesisLabel: entry.id === 'fh-aachen-msc-computer-science'
      ? t('career.masterThesis')
      : entry.id === 'fh-aachen-bsc-computer-science' ? t('career.bachelorThesis') : undefined,
  }
}))
const period = usePeriodLabel('month')
usePageHead('/cv', 'career.metaTitle', 'career.intro')

const experience = computed(() => positions.value.map((position) => ({
  ...position,
  projects: (experienceEngagements[position.id] ?? []).filter((id) => byId(cv.value.engagements, id)),
})))
</script>

<template>
  <div class="frame section cv-page">
    <div class="cv-heading">
      <div>
        <p class="section-label">{{ t('career.cv') }}</p>
        <h1 class="page-title">{{ t('app.name') }}</h1>
        <p class="page-lead">{{ t('career.intro') }}</p>
      </div>
      <UiButton as-child size="lg">
        <NuxtLink :to="`${localePath('/')}#contact`">{{ t('hero.cta') }}</NuxtLink>
      </UiButton>
    </div>
    <div class="cv-grid">
      <section>
        <h2>{{ t('career.experience') }}</h2>
        <ol class="cv-jobs" role="list">
          <li v-for="position in experience" :key="position.id" class="home-panel">
            <div class="cv-position">
              <div>
                <h3>{{ position.titleKey ? t(position.titleKey) : position.title }}</h3>
                <p>{{ position.employer }}</p>
              </div>
              <p>{{ period(position) }}</p>
            </div>
            <ul v-if="position.projects.length" class="cv-projects" role="list">
              <li v-for="project in position.projects" :key="project">
                <component :is="engagementIcons[project]" class="service-icon" aria-hidden="true" />
                <div>
                  <p class="font-semibold">{{ t(`work.results.${project}.title`) }}</p>
                  <p>{{ t(`work.results.${project}.fact`) }}</p>
                </div>
              </li>
            </ul>
          </li>
        </ol>
      </section>
      <aside class="cv-sidebar">
        <section>
          <h2>{{ t('career.education') }}</h2>
          <ol class="cv-education" role="list">
            <li v-for="entry in degrees" :key="entry.id">
              <div class="cv-degree">
                <p class="font-semibold">{{ entry.degree }}</p>
                <p class="cv-degree-period">{{ period(entry) }}</p>
              </div>
              <p class="cv-degree-meta">{{ entry.grade === undefined ? entry.institution : t('career.grade', {
                institution: entry.institution,
                grade: n(entry.grade, { minimumFractionDigits: 1 }),
              }) }}</p>
              <div v-if="entry.thesis" class="cv-thesis">
                <p v-if="entry.thesisLabel" class="cv-thesis-label">{{ entry.thesisLabel }}</p>
                <p lang="de">{{ entry.thesis }}</p>
              </div>
            </li>
          </ol>
        </section>
        <section v-for="layer in stackLayers" :key="layer">
          <h2>{{ t(`stack.layers.${layer}.title`) }}</h2>
          <ul class="stack-tools" role="list">
            <li v-for="tool in tools[layer].tiles" :key="tool.name">
              <a :href="tool.home" rel="noopener noreferrer">
                <StackToolLogo :tool="tool" />
                {{ tool.name }}<span v-if="tool.name === 'Go'" class="sr-only">, {{ t('stack.goDescription') }}</span>
              </a>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>
