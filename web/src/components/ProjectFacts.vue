<script setup lang="ts">
import { computed } from 'vue'
import { GovueBadge, useLanguage } from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'
import { hasFacts, languageShares, releaseDate, safeUrl, type CvProject } from '../lib/cv'

// What a project shows on the index and on its own page: the hand written
// description and what GitHub knows. A part the project has no data for is
// left out entirely, with no heading and no dash in its place. A project with
// no part at all renders no element, so the page around it keeps no empty box.
const props = defineProps<{ project: CvProject }>()

const { locale } = useLanguage()
const copy = useCopy()

const description = computed(() => props.project.description.trim())
const shares = computed(() => languageShares(props.project))
const release = computed(() => {
  const latest = props.project.latest_release
  if (!latest || latest.tag === '') {
    return undefined
  }
  return {
    tag: latest.tag,
    url: safeUrl(latest.url),
    date: releaseDate(latest.published_at, locale.value),
  }
})
</script>

<template>
  <div v-if="hasFacts(project)" class="flex flex-col gap-3">
    <p v-if="description" class="text-text">{{ description }}</p>

    <dl v-if="shares.length > 0 || release" class="flex flex-col gap-2 text-sm">
      <div v-if="shares.length > 0" class="flex flex-wrap items-center gap-2">
        <dt class="text-text-muted">{{ copy.projectLanguages }}</dt>
        <dd class="flex flex-wrap gap-1">
          <GovueBadge v-for="share in shares" :key="share.name">
            {{ share.name }} {{ share.percent < 1 ? '<1' : share.percent }}&nbsp;%
          </GovueBadge>
        </dd>
      </div>
      <div v-if="release" class="flex flex-wrap items-center gap-2">
        <dt class="text-text-muted">{{ copy.projectRelease }}</dt>
        <dd>
          <a
            v-if="release.url"
            :href="release.url"
            rel="noopener noreferrer"
            class="font-medium text-accent-text underline-offset-2 hover:underline"
            >{{ release.tag }}</a
          >
          <span v-else class="font-medium text-text">{{ release.tag }}</span>
          <span v-if="release.date" class="text-text-muted"> · {{ release.date }}</span>
        </dd>
      </div>
    </dl>
  </div>
</template>
