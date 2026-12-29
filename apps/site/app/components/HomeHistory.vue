<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { monthOf, newestFirst, type Period } from '../../shared/cv'
import { hiddenEducation, hiddenExperience } from '../../shared/layers'
import portrait from '~/assets/portrait.jpg'

const { t, locale } = useI18n()
const cv = useCv()

const hiddenExperienceSet = new Set(hiddenExperience)
const hiddenEducationSet = new Set(hiddenEducation)

const entries = computed(() =>
  newestFirst([
    ...cv.value.experience
      .filter((position) => !hiddenExperienceSet.has(position.id))
      .map(({ title, employer, ...position }) => ({ ...position, title, place: employer })),
    ...cv.value.education
      .filter((education) => !hiddenEducationSet.has(education.id))
      .map(({ degree, institution, ...education }) => ({ ...education, title: degree, place: institution })),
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
</script>

<template>
  <section id="history" class="border-t bg-muted">
    <div class="frame section">
      <h2>{{ t('history.heading') }}</h2>

      <div class="grid gap-12 md:grid-cols-[minmax(0,1fr)_18.75rem]">
        <ol class="flex flex-col gap-5">
          <li v-for="entry in entries" :key="entry.id" class="border-t pt-3 sm:grid sm:grid-cols-2">
            <p class="row-span-2 text-sm text-muted-foreground">{{ dates(entry) }}</p>
            <p class="text-lg font-medium">{{ entry.title }}</p>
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
        </div>
      </div>
    </div>
  </section>
</template>
