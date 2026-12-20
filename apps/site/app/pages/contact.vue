<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { buildHead } from '../../shared/seo'
import { ogHeight, ogPath, ogWidth } from '../../shared/og'

// The page is thin: it sets the head and shows the form.
const { t, locale } = useI18n()
const settings = useSiteSettings()

useHead(() =>
  buildHead({
    settings,
    locale: locale.value,
    path: '/contact',
    title: t('contact.meta.title'),
    description: t('contact.meta.description'),
    image: {
      url: `${settings.siteUrl}${ogPath(locale.value)}`,
      width: ogWidth,
      height: ogHeight,
      alt: t('meta.imageAlt'),
    },
  }),
)
</script>

<template>
  <section class="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
    <div class="max-w-2xl">
      <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t('contact.title') }}</h1>
      <p class="mt-6 text-lg">{{ t('contact.lead') }}</p>
      <div class="mt-10">
        <noscript>
          <p>{{ t('contact.noscript') }}</p>
        </noscript>
        <!-- The form is drawn in the browser only. A form of the prerendered page would send its
             fields in the address if it were submitted before the script has loaded. -->
        <ClientOnly><ContactForm /></ClientOnly>
      </div>
    </div>
  </section>
</template>
