<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The name on the left, the language and the theme control of the UI library on the right.
const { t, locale, locales, setLocale } = useI18n()
const localePath = useLocalePath()

// The language goes through setLocale, which stores the choice and keeps the visitor on the page.
const language = computed({
  get: () => locale.value,
  set: (code: string) => {
    void setLocale(code as typeof locale.value)
  },
})
const languages = computed(() => locales.value.map((item) => ({ code: item.code, name: item.name ?? item.code })))
const languageLabel = computed(() =>
  t('preferences.languageCurrent', {
    name: languages.value.find((item) => item.code === locale.value)?.name ?? locale.value,
  }),
)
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
      <CustomHeaderControls
        v-model="language"
        class="ml-auto"
        :locales="languages"
        :language-label="languageLabel"
        :theme-label="t('preferences.theme')"
        :light-label="t('theme.light')"
        :dark-label="t('theme.dark')"
        :system-label="t('theme.system')"
      />
    </div>
  </header>
</template>
