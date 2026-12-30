<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import type { Project } from '../../shared/cv'
import { formatReleaseDate } from '../../shared/projects'

// One project. The slot `picture` takes a preview above the name. The line of the release is there
// from the start, so nothing moves when it is filled later.
const props = defineProps<{
  project: Project
  /** False while a missing release may only be missing in the data of the build. */
  releasesKnown: boolean
}>()
const { t, te, locale } = useI18n()

// A value that is newer than this site has no text yet.
const label = (key: string, value: string) => (te(key) ? t(key) : value.replaceAll('_', ' '))
const state = computed(() => label(`projects.states.${props.project.state}`, props.project.state))
const licenseKind = computed(() =>
  label(`projects.licenseKinds.${props.project.license_kind}`, props.project.license_kind),
)
const release = computed(() => {
  const latest = props.project.latest_release
  if (latest === null) return props.releasesKnown ? t('projects.card.noRelease') : ''
  const date = formatReleaseDate(latest.published_at, locale.value)
  return date === null ? latest.tag : `${latest.tag} · ${date}`
})
</script>

<template>
  <UiCard :data-project="project.id" class="project-card h-full gap-4 p-6 shadow-none">
    <slot name="picture" />
    <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div class="min-w-0">
        <UiCardTitle class="text-xl leading-tight">{{ project.name }}</UiCardTitle>
        <p class="project-category mt-1 text-sm text-muted-foreground" :data-category="project.category.id">
          {{ project.category.name }}
        </p>
      </div>
      <UiBadge v-if="project.state !== 'active'" variant="secondary" class="project-state" :data-project-state="project.state">
        {{ state }}
      </UiBadge>
    </div>
    <p>{{ project.summary }}</p>
    <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      <dt class="text-muted-foreground">{{ t('projects.card.audience') }}</dt>
      <dd>{{ project.audience }}</dd>
      <dt class="text-muted-foreground">{{ t('projects.card.license') }}</dt>
      <dd>{{ project.license }} · {{ licenseKind }}</dd>
      <dt class="text-muted-foreground">{{ t('projects.card.release') }}</dt>
      <dd :title="release" class="h-5 overflow-x-auto whitespace-nowrap tabular-nums [scrollbar-width:none]">
        {{ release }}
      </dd>
    </dl>
    <div class="mt-auto">
      <ul class="flex flex-wrap gap-2" :aria-label="t('projects.card.technologies')">
        <li v-for="technology in project.technologies" :key="technology">
          <UiBadge variant="outline">{{ technology }}</UiBadge>
        </li>
      </ul>
      <ProjectLinks :project="project" />
    </div>
  </UiCard>
</template>
