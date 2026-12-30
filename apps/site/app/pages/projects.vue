<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { activeFilterCount, hasActiveSelection, type ProjectSort } from '../../shared/projects'

const { t } = useI18n()
usePageHead('/projects', 'projects.metaTitle', 'projects.metaDescription')

const { query, projects, facets, releasesKnown, search, toggle, sortBy, reset } = useProjectList()
const active = computed(() => activeFilterCount(query.value))
const chosen = computed(() => hasActiveSelection(query.value))
const drawer = ref(false)
const id = useId()

// The reset button goes away with the selection, so the focus moves to the number of results. In the
// drawer it moves to the button that closes it.
const count = useTemplateRef('count')
const apply = useTemplateRef('apply')
async function clear() {
  await reset()
  await nextTick()
  const target = drawer.value ? (apply.value?.$el as HTMLElement | undefined) : count.value
  target?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="frame section projects-page">
    <p class="section-label">{{ t('projects.title') }}</p>
    <h1 class="page-title">{{ t('projects.heading') }}</h1>
    <p class="page-lead">{{ t('projects.intro') }}</p>

    <!-- Without scripts the controls do nothing, so the page is the full list. -->
    <div class="mt-8 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 noscript:block">
      <aside class="project-sidebar hidden lg:block noscript:hidden" :aria-label="t('projects.filters.title')">
        <ProjectFilters :facets="facets" :query="query" @toggle="toggle" />
      </aside>

      <section :aria-labelledby="`${id}-results`">
        <h2 :id="`${id}-results`" class="sr-only">{{ t('projects.results') }}</h2>

        <div class="flex flex-wrap items-end gap-4 noscript:hidden">
          <div class="min-w-0 flex-1 basis-60">
            <UiLabel :for="`${id}-search`" class="mb-2">{{ t('projects.search') }}</UiLabel>
            <UiInput
              :id="`${id}-search`"
              type="search"
              class="h-11 lg:h-9"
              autocomplete="off"
              :model-value="query.q"
              @update:model-value="search(String($event))"
            />
          </div>
          <div>
            <UiLabel :for="`${id}-sort`" class="mb-2">{{ t('projects.sort.label') }}</UiLabel>
            <UiNativeSelect
              :id="`${id}-sort`"
              class="h-11 lg:h-9"
              :model-value="query.sort"
              @update:model-value="sortBy($event as ProjectSort)"
            >
              <UiNativeSelectOption value="release">{{ t('projects.sort.release') }}</UiNativeSelectOption>
              <UiNativeSelectOption value="name">{{ t('projects.sort.name') }}</UiNativeSelectOption>
            </UiNativeSelect>
          </div>
          <UiDrawer v-model:open="drawer">
            <UiDrawerTrigger as-child>
              <UiButton variant="outline" class="h-11 lg:hidden">
                {{ active > 0 ? t('projects.filters.active', { count: active }) : t('projects.filters.title') }}
              </UiButton>
            </UiDrawerTrigger>
            <UiDrawerContent :aria-describedby="undefined">
              <UiDrawerHeader>
                <UiDrawerTitle>{{ t('projects.filters.title') }}</UiDrawerTitle>
              </UiDrawerHeader>
              <div class="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                <ProjectFilters :facets="facets" :query="query" @toggle="toggle" />
              </div>
              <UiDrawerFooter class="border-t">
                <UiButton v-if="chosen" variant="outline" class="h-11" @click="clear">
                  {{ t('projects.filters.reset') }}
                </UiButton>
                <UiDrawerClose as-child>
                  <UiButton ref="apply" class="site-primary-action h-11">
                    {{ t('projects.filters.apply', { count: projects.length }, projects.length) }}
                  </UiButton>
                </UiDrawerClose>
              </UiDrawerFooter>
            </UiDrawerContent>
          </UiDrawer>
        </div>

        <div class="mt-6 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p ref="count" role="status" tabindex="-1" class="text-muted-foreground tabular-nums outline-none">
            {{ t('projects.count', { count: projects.length }, projects.length) }}
          </p>
          <UiButton v-if="chosen && projects.length > 0" variant="outline" @click="clear">
            {{ t('projects.filters.reset') }}
          </UiButton>
        </div>

        <ul v-if="projects.length > 0" class="mt-4 grid gap-4 md:grid-cols-2">
          <li v-for="project in projects" :key="project.id" class="min-w-0">
            <ProjectCard :project="project" :releases-known="releasesKnown" />
          </li>
        </ul>
        <UiEmpty v-else class="mt-4 border">
          <UiEmptyHeader>
            <UiEmptyTitle>{{ t('projects.empty.title') }}</UiEmptyTitle>
            <UiEmptyDescription>{{ t('projects.empty.text') }}</UiEmptyDescription>
          </UiEmptyHeader>
          <UiEmptyContent>
            <UiButton @click="clear">{{ t('projects.filters.reset') }}</UiButton>
          </UiEmptyContent>
        </UiEmpty>
      </section>
    </div>
  </div>
</template>
