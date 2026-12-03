<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  GovueHeader,
  GovueLanguageSwitch,
  GovueNav,
  GovueThemeSwitch,
  useLanguage,
  type NavItem,
} from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'
import { NOT_FOUND_ROUTE_NAME } from '../router'

const route = useRoute()
const router = useRouter()
const { locale } = useLanguage()
const copy = useCopy()

// The uses page adds its own nav item once its own issue lands. A project's
// own page keeps the Projects item current.
const items = computed<NavItem[]>(() => [
  {
    href: router.resolve({ name: 'home', params: { locale: locale.value } }).href,
    label: copy.value.navHome,
    current: route.name === 'home',
  },
  {
    href: router.resolve({ name: 'projects', params: { locale: locale.value } }).href,
    label: copy.value.navProjects,
    current: route.name === 'projects' || route.name === 'project',
  },
  {
    href: router.resolve({ name: 'skills', params: { locale: locale.value } }).href,
    label: copy.value.navSkills,
    current: route.name === 'skills',
  },
  {
    href: router.resolve({ name: 'contact', params: { locale: locale.value } }).href,
    label: copy.value.navContact,
    current: route.name === 'contact',
  },
])

/** linkFor is the current page in another language: same route name,
 *  params and hash, only :locale swapped, so switching never drops a
 *  visitor back to the home page. A repeatable param resolved with no
 *  entries, the not-found route's own pathMatch for instance, drops the
 *  trailing slash the route pattern carries; it is restored for that route
 *  only, so the link is canonical. The legal pages never end in a slash:
 *  govue's /<code>/<page> is the one canonical path. The switch is a plain
 *  link, a full page load: every language is its own prerendered page. The
 *  query stays too: a project's own page names the project in it. */
function linkFor(code: string): string {
  const href = router.resolve({
    name: route.name ?? undefined,
    params: { ...route.params, locale: code },
    query: route.query,
    hash: route.hash,
  }).href
  return route.name === NOT_FOUND_ROUTE_NAME && !href.endsWith('/') ? `${href}/` : href
}
</script>

<template>
  <GovueHeader>
    <template #brand>
      <router-link
        :to="{ name: 'home', params: { locale } }"
        class="inline-flex min-h-11 items-center"
      >
        {{ copy.siteName }}
      </router-link>
    </template>
    <GovueNav :items="items" :aria-label="copy.navLabel" />
    <template #theme>
      <GovueThemeSwitch cycle />
    </template>
    <template #actions>
      <GovueLanguageSwitch :link-for="linkFor" others-only />
    </template>
  </GovueHeader>
</template>
