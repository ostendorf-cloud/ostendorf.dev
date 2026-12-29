<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { ArrowDown } from '@lucide/vue'
import { heroFacts } from '../../shared/cv'

const { t } = useI18n()
const cv = useCv()
const { items } = useProjects()
const facts = computed(() => heroFacts(cv.value, items.value))
</script>

<template>
  <section class="frame hero flex flex-col items-start justify-center py-12">
    <p class="text-xl font-semibold">{{ t('app.name') }}</p>
    <h1 class="mt-5 max-w-[26ch] font-semibold text-balance">{{ t('hero.headline') }}</h1>
    <p class="mt-5 text-xl text-muted-foreground sm:text-2xl">{{ t('hero.topics') }}</p>
    <UiButton as-child size="lg" class="mt-8 rounded-full">
      <a href="#contact">{{ t('hero.cta') }}</a>
    </UiButton>
    <dl v-if="facts.length" class="mt-12 grid w-full gap-5 border-t pt-6 sm:grid-cols-3">
      <div v-for="fact in facts" :key="fact.key" class="flex flex-col-reverse">
        <dt class="text-sm text-muted-foreground">{{ t(`hero.facts.${fact.key}`) }}</dt>
        <dd class="text-3xl font-semibold tabular-nums sm:text-4xl">{{ fact.value }}</dd>
      </div>
    </dl>
    <a href="#work" class="mt-10 inline-flex items-center gap-2 text-primary underline underline-offset-4">
      {{ t('hero.next') }} <ArrowDown aria-hidden="true" class="size-4" />
    </a>
  </section>
</template>
