<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId } from '../../shared/cv'

const { t, n } = useI18n()
const localePath = useLocalePath()
const cv = useCv()
const { positions, education } = useCareer(cv)
const pinnedEducation = usePinnedEducation()
const { layers } = useTechnologies(cv)
const grid = useTemplateRef<HTMLElement>('grid')
const degrees = useCvRows(computed(() => education.value.map((entry) => {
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
})), useTemplateRef<HTMLElement>('education'), grid)
const period = usePeriodLabel('month')
usePageHead('/cv', 'career.metaTitle', 'career.intro')

const experience = useCvRows(computed(() => positions.value.map((position) => ({
  ...position,
  projects: cv.value.engagements.filter((entry) =>
    entry.short_title && entry.experience && position.sourceIds.includes(entry.experience),
  ),
}))), useTemplateRef<HTMLElement>('jobs'), grid)
const groups = useCvRows(layers, useTemplateRef<HTMLElement>('groups'), grid)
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
    <div ref="grid" class="cv-grid">
      <section>
        <h2>{{ t('career.experience') }}</h2>
        <ol ref="jobs" class="cv-jobs" role="list">
          <li v-for="position in experience" :key="position.id" class="home-panel">
            <div class="cv-position">
              <div>
                <h3>{{ position.titleKey ? t(position.titleKey) : position.title }}</h3>
                <p>{{ position.employer }}</p>
              </div>
              <p>{{ period(position) }}</p>
            </div>
            <ul v-if="position.projects.length" class="cv-projects" role="list">
              <li v-for="project in position.projects" :key="project.id">
                <EngagementMark :name="project.icon" class="service-icon" />
                <div>
                  <p class="font-semibold">{{ project.short_title }}</p>
                  <p v-if="project.short_text">{{ project.short_text }}</p>
                </div>
              </li>
            </ul>
          </li>
        </ol>
      </section>
      <aside class="cv-sidebar">
        <section>
          <h2>{{ t('career.education') }}</h2>
          <ol ref="education" class="cv-education" role="list">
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
        <div v-show="groups.length" ref="groups" class="cv-sidebar">
          <section v-for="layer in groups" :key="layer.id">
            <h2>{{ layer.name }}</h2>
            <ul v-if="layer.tiles.length" class="stack-tools" role="list">
              <li v-for="tool in layer.tiles" :key="tool.id">
                <StackTool :tool="tool" />
              </li>
            </ul>
          </section>
        </div>
      </aside>
    </div>
  </div>
</template>
