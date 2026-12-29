<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t } = useI18n()
const racks = [6, 8, 7, 9, 11, 12, 14]
</script>

<template>
  <section class="server-hero">
    <div class="frame server-scene">
      <div class="server-intro">
        <h1>{{ t('app.name') }}</h1>
        <p>{{ t('hero.intro') }}</p>
        <UiButton as-child size="lg">
          <a href="#contact">{{ t('hero.cta') }}</a>
        </UiButton>
      </div>
      <div class="server-racks" aria-hidden="true">
        <div v-for="(slots, index) in racks" :key="index" class="server-rack">
          <div v-for="slot in slots" :key="slot" class="server-slot">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
