<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const { timeline } = useCareer()
const period = usePeriodLabel('year')
</script>

<template>
  <section id="career" class="frame section section-split">
    <div>
      <p class="section-label">{{ t('nav.career') }}</p>
      <h2>{{ t('career.heading') }}</h2>
      <UiButton as-child variant="outline" size="lg">
        <NuxtLink :to="localePath('/cv')">{{ t('career.link') }}</NuxtLink>
      </UiButton>
    </div>
    <ol class="career-timeline" role="list">
      <li v-for="entry in timeline" :key="entry.id">
        <div>
          <p class="font-semibold">{{ entry.titleKey ? t(entry.titleKey) : entry.title }}</p>
          <p class="text-muted-foreground">{{ entry.place }}</p>
        </div>
        <p class="text-muted-foreground">{{ period(entry) }}</p>
      </li>
    </ol>
  </section>
</template>
