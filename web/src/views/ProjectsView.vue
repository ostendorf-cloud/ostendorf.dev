<script setup lang="ts">
import { GovueCard, GovueEmptyState, GovuePage, useLanguage } from '@ostendorf-cloud/govue'

import CvBoundary from '../components/CvBoundary.vue'
import ProjectFacts from '../components/ProjectFacts.vue'
import { useCopy } from '../lib/copy'
import { projectName, useCv } from '../lib/cv'
import type { Locale } from '../lib/language'
import { usePageMeta } from '../lib/pageMeta'
import { pageMeta } from '../lib/seo'

// The project index: every project of the API document, in the order the
// document gives them. The document is read in the browser, see lib/cv.ts.
const { locale } = useLanguage()
const copy = useCopy()
const { state } = useCv()

usePageMeta('projects', () => pageMeta(locale.value as Locale, 'projects'))
</script>

<template>
  <GovuePage width="shell" :title="copy.projectsTitle" :lead="copy.projectsLead">
    <CvBoundary :state="state">
      <template #default="{ document }">
        <GovueEmptyState
          v-if="document.projects.length === 0"
          :title="copy.projectsTitle"
          :description="copy.projectsEmpty"
        />
        <ul v-else class="flex flex-col gap-4">
          <li v-for="project in document.projects" :key="project.id">
            <GovueCard as="article" :title="projectName(project)">
              <!-- The link sits in the body, not in the footer: a bare project
                   has no facts, and a footer under an empty body would leave a
                   band between the title and the link. -->
              <div class="flex flex-col gap-3">
                <ProjectFacts :project="project" />
                <router-link
                  class="self-start font-medium text-accent-text underline-offset-2 hover:underline"
                  :to="{ name: 'project', params: { locale }, query: { id: project.id } }"
                >
                  {{ copy.projectDetails }}<span class="sr-only">: {{ projectName(project) }}</span>
                </router-link>
              </div>
            </GovueCard>
          </li>
        </ul>
      </template>
    </CvBoundary>
  </GovuePage>
</template>
