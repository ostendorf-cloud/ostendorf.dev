<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t, locale, locales, setLocale } = useI18n()
const localePath = useLocalePath()

const sections = ['work', 'products', 'history', 'contact'] as const

const links = computed(() =>
  sections.map((section) => ({ to: `${localePath('/')}#${section}`, label: t(`nav.${section}`) })),
)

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
  <CustomSiteHeader
    v-model="language"
    container-class="frame px-0 sm:px-0"
    :home-to="localePath('/')"
    :home-label="t('nav.home')"
    :nav-label="t('nav.label')"
    :links="links"
    :locales="languages"
    :language-label="languageLabel"
    :theme-label="t('preferences.theme')"
    :light-label="t('theme.light')"
    :dark-label="t('theme.dark')"
    :system-label="t('theme.system')"
  >
    <template #logo><span class="text-lg">{{ t('app.name') }}</span></template>
  </CustomSiteHeader>
</template>
