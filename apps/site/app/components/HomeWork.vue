<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { Cloud, CodeXml, Container, FolderSync, KeyRound, Server, Wrench } from '@lucide/vue'
import { byId } from '../../shared/cv'
import { engagements, engagementTechnologies } from '../../shared/layers'

const icons = {
  'openstack-private-cloud-platform': Cloud,
  'kubernetes-self-service-automation': Container,
  'vmware-migration-sovereign-cloud': FolderSync,
  'vmware-migration-public-sector': Server,
  'magnum-kubernetes-poc': Wrench,
  'cluster-api-provider-openstack': CodeXml,
  'kubelet-credential-provider': KeyRound,
}

const { t } = useI18n()
const cv = useCv()
const period = usePeriodLabel('year')
const results = computed(() =>
  engagements.flatMap((id) => {
    const entry = byId(cv.value.engagements, id)
    return entry ? [{ ...entry, icon: icons[id], technologies: engagementTechnologies[id] }] : []
  }),
)
</script>

<template>
  <section id="work" class="frame section">
    <p class="section-label">{{ t('nav.work') }}</p>
    <h2>{{ t('work.heading') }}</h2>
    <ul class="work-list" role="list">
      <li v-for="item in results" :key="item.id" class="home-panel">
        <component :is="item.icon" class="service-icon work-icon" aria-hidden="true" />
        <h3>{{ t(`work.results.${item.id}.title`) }}</h3>
        <p>{{ t(`work.results.${item.id}.fact`) }}</p>
        <ul class="flex flex-wrap gap-2" :aria-label="t('projects.card.technologies')">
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
