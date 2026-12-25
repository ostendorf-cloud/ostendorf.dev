<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The name, the way to the sections of the home page and the controls of the UI library, on the
// navy of the hero. The row wraps in two on a phone.
const { t, locale, locales, setLocale } = useI18n()
const localePath = useLocalePath()

const sections = ['work', 'history', 'tools', 'contact'] as const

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
  <header class="hero">
    <div
      class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6"
    >
      <NuxtLink
        :to="localePath('/')"
        :aria-label="t('nav.home')"
        class="rounded-md text-lg font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        {{ t('app.name') }}
      </NuxtLink>
      <nav :aria-label="t('nav.label')" class="order-last w-full sm:order-none sm:ml-auto sm:w-auto">
        <ul class="flex flex-wrap justify-between gap-x-2 sm:gap-x-4">
          <li v-for="section in sections" :key="section">
            <NuxtLink
              :to="`${localePath('/')}#${section}`"
              class="block rounded-md py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              {{ t(`nav.${section}`) }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
      <CustomHeaderControls
        v-model="language"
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
