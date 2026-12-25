<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The ways to write: the mail address of the running site, GitHub and LinkedIn, and where he works.
const { t } = useI18n()
const links = useSiteLinks()
const { employer, profiles } = useProfile()

const linkClass =
  'rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring'
</script>

<template>
  <section id="contact" class="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
    <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t('contact.heading') }}</h2>
    <p v-if="links.email && links.emailAddress" :data-ss-any="links.emailAddress" class="mt-8 text-2xl">
      <a :class="linkClass" class="break-all" :href="links.email">{{ links.emailAddress }}</a>
    </p>
    <ul class="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-lg">
      <li v-for="profile in profiles" :key="profile.href">
        <a :class="linkClass" class="inline-block py-1" :href="profile.href" rel="noopener noreferrer">{{
          profile.label
        }}</a>
      </li>
    </ul>
    <i18n-t keypath="contact.employer" tag="p" class="mt-8 text-muted-foreground">
      <template #employer>
        <a :class="linkClass" :href="employer.href" rel="noopener noreferrer">{{ employer.name }}</a>
      </template>
    </i18n-t>
  </section>
</template>
