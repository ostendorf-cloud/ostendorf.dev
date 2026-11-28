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

// Only the home page exists so far; projects, skills and the uses page
// each add their own nav item once their own issue lands.
const items = computed<NavItem[]>(() => [
  {
    href: router.resolve({ name: 'home', params: { locale: locale.value } }).href,
    label: copy.value.navHome,
    current: route.name === 'home',
  },
])

/** linkFor is the current page in another language: same route name,
 *  params and hash, only :locale swapped, so switching never drops a
 *  visitor back to the home page. A repeatable param resolved with no
 *  entries, the not-found route's own pathMatch for instance, drops the
 *  trailing slash the route pattern carries; it is restored for that route
 *  only, so the link is canonical. The legal pages never end in a slash:
 *  govue's /<code>/<page> is the one canonical path. The switch is a plain
 *  link, a full page load: every language is its own prerendered page. */
function linkFor(code: string): string {
  const href = router.resolve({
    name: route.name ?? undefined,
    params: { ...route.params, locale: code },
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
