<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { linkedin } from '../../shared/profile'

const { t } = useI18n()
const links = useSiteLinks()
</script>

<template>
  <section id="contact" class="frame section border-t">
    <h2>{{ t('contact.heading') }}</h2>
    <ul class="flex flex-wrap items-baseline gap-x-8 gap-y-3">
      <li v-if="links.email && links.emailAddress" :data-ss-any="links.emailAddress">
        <a class="home-text-link break-all text-xl sm:text-2xl" :href="links.email">{{ links.emailAddress }}</a>
      </li>
      <li>
        <a class="home-text-link" :href="linkedin" rel="noopener noreferrer">{{ t('contact.linkedin') }}</a>
      </li>
    </ul>
  </section>
</template>
