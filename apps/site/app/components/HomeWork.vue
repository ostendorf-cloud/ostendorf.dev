<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, yearOf, type Engagement } from '../../shared/cv'
import { engagements } from '../../shared/layers'

const { t } = useI18n()
const cv = useCv()
const results = computed(() =>
  engagements.flatMap((id) => {
    const entry = byId(cv.value.engagements, id)
    return entry ? [entry] : []
  }),
)

// One year when it started and ended in the same year, "since" while it goes on. Intl.formatRange
// is not used: Node and the browser write different spaces, so the page would not hydrate.
function years({ start, end }: Engagement): string {
  if (start === null) return ''
  const from = yearOf(start)
  if (end === null) return t('dates.since', { date: from })
  return yearOf(end) === from ? String(from) : t('dates.range', { from, to: yearOf(end) })
}
</script>

<template>
  <section id="work">
    <div class="frame section">
      <h2>{{ t('work.heading') }}</h2>
      <ul class="grid gap-4 md:grid-cols-6 xl:grid-cols-12">
        <li
          v-for="(item, index) in results"
          :key="item.id"
          class="reveal min-w-0"
          :class="index < 3 ? 'md:col-span-2 xl:col-span-4' : 'md:col-span-3'"
        >
          <UiCard class="h-full gap-3 p-6 shadow-none">
            <p class="text-sm font-medium text-muted-foreground">{{ item.industry }} · {{ years(item) }}</p>
            <h3 class="text-xl leading-tight font-semibold">{{ t(`work.results.${item.id}.title`) }}</h3>
            <details>
              <summary class="w-fit cursor-pointer py-1 text-primary">
                {{ t('work.details') }}<span class="sr-only"> {{ t(`work.results.${item.id}.title`) }}</span>
              </summary>
              <p class="mt-2">{{ t(`work.results.${item.id}.fact`) }}</p>
            </details>
          </UiCard>
        </li>
      </ul>
    </div>
  </section>
</template>
