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
  <section id="work" class="frame section border-t">
    <h2>{{ t('work.heading') }}</h2>
    <ul class="work-list divide-y border-y" role="list">
      <li v-for="item in results" :key="item.id">
        <p class="text-sm font-medium text-muted-foreground">
          {{ item.industry }}<template v-if="item.start"> · {{ years(item) }}</template>
        </p>
        <div>
          <h3 class="text-xl font-semibold">{{ t(`work.results.${item.id}.title`) }}</h3>
          <p class="mt-1 text-muted-foreground">{{ t(`work.results.${item.id}.fact`) }}</p>
        </div>
      </li>
    </ul>
  </section>
</template>
