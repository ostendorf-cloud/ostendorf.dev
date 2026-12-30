<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { Bot, ClipboardList, Cloud, CodeXml, Container, GitBranch, MoveRight, Workflow } from '@lucide/vue'

const { t } = useI18n()
const services = [
  { id: 'consulting', icon: ClipboardList },
  { id: 'management', icon: Workflow },
  { id: 'cloud', icon: Cloud },
  { id: 'kubernetes', icon: Container },
  { id: 'migration', icon: MoveRight },
  { id: 'automation', icon: GitBranch },
  { id: 'software', icon: CodeXml },
  { id: 'agents', icon: Bot },
]
</script>

<template>
  <section id="services" class="frame section">
    <p class="section-label">{{ t('nav.services') }}</p>
    <h2>{{ t('services.heading') }}</h2>
    <ul class="service-grid" role="list">
      <li v-for="service in services" :key="service.id" class="home-panel">
        <component :is="service.icon" class="service-icon" aria-hidden="true" />
        <h3>{{ t(`services.items.${service.id}.title`) }}</h3>
        <p>{{ t(`services.items.${service.id}.text`) }}</p>
      </li>
    </ul>
  </section>
</template>
