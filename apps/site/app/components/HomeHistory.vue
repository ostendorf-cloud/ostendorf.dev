<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, monthOf, newestFirst, type Period } from '../../shared/cv'
import { degrees, positions } from '../../shared/layers'
import portrait from '~/assets/portrait.jpg'

// Positions and degrees in one list, newest first, with the portrait and a few facts beside it.
const { t, locale } = useI18n()
const cv = useCv()

const entries = computed(() =>
  newestFirst([
    ...positions.map((id) => {
      const { title, employer, ...position } = byId(cv.value.experience, id)
      return { ...position, title, place: employer }
    }),
    ...degrees.map((id) => {
      const { degree, institution, ...education } = byId(cv.value.education, id)
      return { ...education, title: degree, place: institution }
    }),
  ]),
)

const month = computed(
  () => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
)
// Each month on its own: Intl.formatRange writes other spaces in Node than in the browser.
function dates({ start, end }: Period): string {
  const from = month.value.format(monthOf(start))
  return end === null
    ? t('dates.since', { date: from })
    : t('dates.range', { from, to: month.value.format(monthOf(end)) })
}

const languages = computed(() =>
  new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(cv.value.languages.map((item) => item.name)),
)
</script>

<template>
  <section id="history" class="border-t bg-muted">
    <div class="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
      <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t('history.heading') }}</h2>

      <div class="mt-12 grid gap-12 md:grid-cols-[minmax(0,1fr)_18.75rem]">
        <ol class="flex flex-col gap-8">
          <li v-for="entry in entries" :key="entry.id" class="border-l-2 border-input pl-5">
            <p class="text-sm text-muted-foreground">{{ dates(entry) }}</p>
            <p class="mt-1 text-lg font-medium">{{ entry.title }}</p>
            <p>{{ entry.place }}</p>
          </li>
        </ol>

        <div class="w-full max-w-[18.75rem] md:order-none">
          <img
            :src="portrait"
            :alt="t('history.portraitAlt')"
            width="600"
            height="750"
            loading="lazy"
            class="aspect-[4/5] h-auto w-full rounded-lg object-cover"
          />
          <ul class="mt-5 flex flex-col gap-1">
            <li>{{ cv.contact.address.city }}</li>
            <li>{{ t('history.master') }}</li>
            <li>{{ languages }}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
