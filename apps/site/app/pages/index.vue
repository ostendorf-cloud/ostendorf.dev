<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { buildHead } from '../../shared/seo'
import { ogHeight, ogPath, ogWidth } from '../../shared/og'

// The page is thin: it sets the head and shows the profile.
const { t, locale } = useI18n()
const settings = useSiteSettings()
const localePath = useLocalePath()
const links = useSiteLinks()
const { employer, profiles } = useProfile()

useHead(() =>
  buildHead({
    settings,
    locale: locale.value,
    title: t('meta.title'),
    description: t('meta.description'),
    image: {
      // The site address holds the base path already.
      url: `${settings.siteUrl}${ogPath(locale.value)}`,
      width: ogWidth,
      height: ogHeight,
      alt: t('meta.imageAlt'),
    },
  }),
)

const linkClass =
  'font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none rounded-sm'
</script>

<template>
  <section class="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
    <div class="max-w-2xl">
      <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t('home.title') }}</h1>
      <i18n-t keypath="home.role" tag="p" class="mt-6 text-lg">
        <template #employer>
          <a :class="linkClass" :href="employer.href" rel="noopener noreferrer">{{ employer.name }}</a>
        </template>
      </i18n-t>
      <p class="mt-3 text-muted-foreground">{{ t('home.intro') }}</p>
      <ul class="mt-8 flex flex-col gap-2">
        <li v-for="profile in profiles" :key="profile.href">
          <a :class="linkClass" :href="profile.href" rel="noopener noreferrer">{{ profile.label }}</a>
          <span class="text-muted-foreground"> — {{ profile.handle }}</span>
        </li>
        <li v-if="links.email && links.emailAddress" :data-ss-any="links.emailAddress">
          <a :class="linkClass" :href="links.email">{{ t('home.email') }}</a>
          <span class="text-muted-foreground"> — {{ links.emailAddress }}</span>
        </li>
        <li>
          <NuxtLink :class="linkClass" :to="localePath('/contact')">{{ t('home.contactForm') }}</NuxtLink>
        </li>
      </ul>
    </div>
  </section>
</template>
