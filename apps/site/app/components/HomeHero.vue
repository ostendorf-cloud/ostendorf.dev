<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <section class="frame py-24 text-center sm:py-36">
    <h1 class="identity font-semibold">{{ t('app.name') }}</h1>
    <p class="mt-5 text-2xl tracking-tight text-balance text-muted-foreground sm:text-4xl">
      {{ t('hero.headline') }}
    </p>
    <UiButton as-child size="lg" class="mt-8 rounded-full">
      <a href="#contact">{{ t('hero.cta') }}</a>
    </UiButton>
  </section>
</template>
