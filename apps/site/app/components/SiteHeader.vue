<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The name on the left. On the right, in this order: the language control and the color mode control.
// On a phone the right side wraps below the name, so nothing scrolls sideways.
const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <header class="sticky top-0 z-40 border-b bg-background">
    <div
      class="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6"
    >
      <NuxtLink
        :to="localePath('/')"
        :aria-label="t('nav.home')"
        class="rounded-md font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {{ t('app.name') }}
      </NuxtLink>
      <nav :aria-label="t('nav.label')" class="ml-auto flex items-center gap-2">
        <NuxtLink
          :to="localePath('/contact')"
          class="rounded-md px-2 py-1 text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {{ t('nav.contact') }}
        </NuxtLink>
        <LanguageMenu />
        <ThemeMenu />
      </nav>
    </div>
  </header>
</template>
