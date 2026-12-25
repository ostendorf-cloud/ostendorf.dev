<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The first view: the headline over the full width, two sentences and the way to the contact
// section. The navy field continues the header.
const { t } = useI18n()
</script>

<template>
  <section class="hero">
    <div class="mx-auto flex min-h-[36rem] w-full max-w-6xl flex-col justify-center px-4 py-16 sm:px-6">
      <h1 class="headline font-semibold tracking-tight text-balance">{{ t('hero.headline') }}</h1>
      <p class="mt-8 max-w-xl text-lg text-(--hero-muted) sm:text-xl">{{ t('hero.lead') }}</p>
      <div class="mt-8">
        <UiButton as-child size="lg">
          <a href="#contact">{{ t('hero.cta') }}</a>
        </UiButton>
      </div>
    </div>
  </section>
</template>
