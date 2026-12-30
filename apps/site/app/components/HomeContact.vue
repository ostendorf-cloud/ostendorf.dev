<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { linkedin } from '../../shared/profile'

const { t } = useI18n()
const links = useSiteLinks()
</script>

<template>
  <section id="contact" class="home-contact">
    <div class="frame section">
      <h2>{{ t('contact.heading') }}</h2>
      <p class="text-lg">{{ t('contact.intro') }}</p>
      <div class="home-actions">
        <UiButton v-if="links.email && links.emailAddress" class="contact-email" as-child size="lg">
          <a :href="links.email" :data-ss-any="links.emailAddress" class="break-all">{{ links.emailAddress }}</a>
        </UiButton>
        <UiButton as-child variant="outline" size="lg">
          <a :href="linkedin" rel="noopener noreferrer">{{ t('contact.linkedin') }}</a>
        </UiButton>
      </div>
    </div>
  </section>
</template>
