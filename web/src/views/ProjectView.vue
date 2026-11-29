<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { GovueEmptyState, GovuePage, useLanguage } from '@ostendorf-cloud/govue'

import CvBoundary from '../components/CvBoundary.vue'
import ProjectFacts from '../components/ProjectFacts.vue'
import { useCopy } from '../lib/copy'
import { projectName, repositoryUrl, useCv, type CvProject } from '../lib/cv'
import type { Locale } from '../lib/language'
import { usePageMeta } from '../lib/pageMeta'
import { pageMeta, projectMeta } from '../lib/seo'

// One project. The route table is static and govue's frontend serves only
// prerendered pages, so the project is named by the query, ?id=<project id>,
// and this one shell page answers every project. Its title and description
// are the generic pair until the document is loaded.
const route = useRoute()
const router = useRouter()
const { locale } = useLanguage()
const copy = useCopy()
const { state } = useCv()

const id = computed(() => {
  const value = route.query.id
  return (Array.isArray(value) ? value[0] : value) ?? ''
})

const project = computed<CvProject | undefined>(() =>
  state.value.status === 'ready'
    ? state.value.document.projects.find((p) => p.id === id.value)
    : undefined,
)

const shell = computed(() => pageMeta(locale.value as Locale, 'project'))

usePageMeta(
  'project',
  () =>
    project.value
      ? projectMeta(locale.value as Locale, projectName(project.value), project.value.description)
      : shell.value,
  () => (project.value ? `?id=${encodeURIComponent(project.value.id)}` : ''),
)

// A visit without an id has nothing to show: the sitemap lists the shell, so
// the route stays, and the visitor goes on to the index. After mount only, so
// the prerendered shell and the hydration render the same markup.
onMounted(() => {
  if (id.value === '') {
    void router.replace({ name: 'projects', params: { locale: locale.value } })
  }
})
</script>

<template>
  <GovuePage width="reading" :title="project ? projectName(project) : shell.title">
    <p>
      <router-link
        class="text-accent-text underline-offset-2 hover:underline"
        :to="{ name: 'projects', params: { locale } }"
      >
        {{ copy.projectBack }}
      </router-link>
    </p>
    <CvBoundary :state="state">
      <GovueEmptyState v-if="!project" :title="shell.title" :description="copy.projectUnknown" />
      <template v-else>
        <ProjectFacts :project="project" />
        <p v-if="repositoryUrl(project)">
          <a
            :href="repositoryUrl(project)"
            rel="noopener noreferrer"
            class="font-medium text-accent-text underline-offset-2 hover:underline"
            >{{ copy.projectRepository }}</a
          >
        </p>
      </template>
    </CvBoundary>
  </GovuePage>
</template>
