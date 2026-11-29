<script setup lang="ts">
import { GovueEmptyState, GovuePage, useLanguage } from '@ostendorf-cloud/govue'

import CvBoundary from '../components/CvBoundary.vue'
import { useCopy } from '../lib/copy'
import {
  certificateEvidence,
  groupSkills,
  groupTools,
  projectEvidence,
  skillLevel,
  useCv,
  type CvSkill,
} from '../lib/cv'
import type { Locale } from '../lib/language'
import { usePageMeta } from '../lib/pageMeta'
import { pageMeta } from '../lib/seo'

// The skills and the tools, grouped. A level is shown in words, never as a bar
// or a number. The evidence of a skill links to the project page it names and
// names the certificate it points to, with an expired mark. Experience is not
// served and not shown. The document is read in the browser, see lib/cv.ts.
const { locale } = useLanguage()
const copy = useCopy()
const { state } = useCv()

usePageMeta('skills', () => pageMeta(locale.value as Locale, 'skills'))

/** levelWord is the level of a skill in words, or undefined for a level this
 *  site does not know. */
function levelWord(skill: CvSkill): string | undefined {
  const level = skillLevel(skill.level)
  return level ? copy.value.skillLevels[level] : undefined
}

/** toolGroupLabel is the name of a tool group, or the generic one for a group
 *  this site has no name for. */
function toolGroupLabel(id: string): string {
  const names: Record<string, string> = copy.value.toolGroups
  return names[id] ?? copy.value.skillsOther
}
</script>

<template>
  <GovuePage width="shell" :title="copy.skillsTitle" :lead="copy.skillsLead">
    <CvBoundary :state="state">
      <template #default="{ document }">
        <GovueEmptyState
          v-if="document.skills.length === 0 && document.tools.length === 0"
          :title="copy.skillsTitle"
          :description="copy.skillsEmpty"
        />
        <div v-else class="flex flex-col gap-8">
          <section
            v-for="group in groupSkills(document)"
            :key="`skills-${group.id}`"
            :aria-labelledby="`skills-${group.id}`"
            class="flex flex-col gap-3"
          >
            <h2 :id="`skills-${group.id}`" class="text-xl font-semibold text-text">
              {{ group.name ?? copy.skillsOther }}
            </h2>
            <ul class="flex flex-col gap-4">
              <li v-for="skill in group.skills" :key="skill.id" class="flex flex-col gap-1">
                <p class="flex flex-wrap items-baseline gap-x-2">
                  <span class="font-medium text-text">{{ skill.name }}</span>
                  <span v-if="levelWord(skill)" class="text-sm text-text-muted">{{
                    levelWord(skill)
                  }}</span>
                </p>
                <!-- Only a skill with evidence this page can show gets the
                     line: a skill without any implies none. -->
                <div
                  v-if="
                    projectEvidence(skill, document).length > 0 ||
                    certificateEvidence(skill, document).length > 0
                  "
                  class="flex flex-wrap items-baseline gap-x-2 text-sm"
                >
                  <span class="text-text-muted">{{ copy.skillEvidence }}</span>
                  <ul class="flex flex-wrap gap-x-3">
                    <li v-for="item in projectEvidence(skill, document)" :key="item.id">
                      <router-link
                        v-if="item.hasPage"
                        class="font-medium text-accent-text underline-offset-2 hover:underline"
                        :to="{ name: 'project', params: { locale }, query: { id: item.id } }"
                        >{{ item.name }}</router-link
                      >
                      <span v-else class="text-text">{{ item.name }}</span>
                    </li>
                    <li
                      v-for="item in certificateEvidence(skill, document)"
                      :key="`cert-${item.id}`"
                    >
                      <span class="text-text">{{ item.name }}</span>
                      <span v-if="item.issuer.trim() !== ''" class="text-text-muted">
                        · {{ item.issuer }}</span
                      >
                      <span v-if="item.expired" class="text-text-muted">
                        ({{ copy.certificateExpired }})</span
                      >
                    </li>
                  </ul>
                </div>
              </li>
            </ul>
          </section>

          <section
            v-if="document.tools.length > 0"
            aria-labelledby="tools"
            class="flex flex-col gap-4"
          >
            <h2 id="tools" class="text-xl font-semibold text-text">{{ copy.toolsTitle }}</h2>
            <section
              v-for="group in groupTools(document.tools)"
              :key="group.id"
              :aria-labelledby="`tools-${group.id}`"
              class="flex flex-col gap-2"
            >
              <h3 :id="`tools-${group.id}`" class="text-base font-semibold text-text">
                {{ toolGroupLabel(group.id) }}
              </h3>
              <ul class="flex flex-col gap-2">
                <li v-for="tool in group.tools" :key="tool.id">
                  <span class="font-medium text-text">{{ tool.name }}</span>
                  <span v-if="tool.description.trim() !== ''" class="text-text-muted">
                    · {{ tool.description }}</span
                  >
                </li>
              </ul>
            </section>
          </section>
        </div>
      </template>
    </CvBoundary>
  </GovuePage>
</template>
