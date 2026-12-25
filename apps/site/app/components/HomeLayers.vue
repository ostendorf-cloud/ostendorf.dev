<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { byId, projectName, yearOf, type Engagement, type LinkType, type Project } from '../../shared/cv'
import { furtherProjects, layers } from '../../shared/layers'

// The work on every layer of the stack: the drawing on the left, a section for each layer on the
// right, and below them a plain list of further projects.
const { t } = useI18n()
const cv = useCv()
const active = useActiveLayer(layers.map((layer) => layer.id))

const sections = computed(() =>
  layers.map((layer) => ({
    id: layer.id,
    name: t(`work.layer.${layer.id}.name`),
    text: t(`work.layer.${layer.id}.text`),
    engagements: layer.engagements.map((id) => byId(cv.value.engagements, id)),
    projects: layer.projects.map((id) => byId(cv.value.projects, id)),
    ownPlatform: 'ownPlatform' in layer,
  })),
)

const further = computed(() =>
  furtherProjects.map((id) => byId(cv.value.projects, id)).filter((project) => !project.archived),
)

// One year when it started and ended in the same year, "since" while it goes on. Intl.formatRange
// is not used: Node and the browser write different spaces, so the page would not hydrate.
function years({ start, end }: Engagement): string {
  const from = yearOf(start)
  if (end === null) return t('dates.since', { date: from })
  return yearOf(end) === from ? String(from) : t('dates.range', { from, to: yearOf(end) })
}

const linkTypes: readonly string[] = ['repository', 'docs', 'demo'] satisfies LinkType[]
const linksOf = (project: Project) => (project.links ?? []).filter((link) => linkTypes.includes(link.type))

const linkClass =
  'rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring'
</script>

<template>
  <section id="work" class="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
    <h2 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{{ t('work.heading') }}</h2>

    <div class="mt-12 grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div class="lg:sticky lg:top-8 lg:self-start">
        <LayerStack :layers="sections" :active="active" />
      </div>

      <div class="flex min-w-0 flex-col gap-16">
        <section
          v-for="section in sections"
          :id="`layer-${section.id}`"
          :key="section.id"
          class="border-t pt-6 lg:min-h-[28rem]"
          :aria-labelledby="`layer-${section.id}-name`"
        >
          <h3 :id="`layer-${section.id}-name`" class="text-2xl font-semibold tracking-tight">
            {{ section.name }}
          </h3>
          <p class="mt-3 text-lg">{{ section.text }}</p>

          <div v-if="section.engagements.length > 0" class="mt-8">
            <h4 class="font-semibold">{{ t('work.client') }}</h4>
            <ul class="mt-3 flex flex-col gap-5">
              <li v-for="engagement in section.engagements" :key="engagement.id">
                <p class="font-medium">{{ engagement.title }}</p>
                <p class="text-sm text-muted-foreground">
                  {{ engagement.industry }} · {{ years(engagement) }}
                </p>
                <details class="mt-1 text-sm">
                  <summary
                    class="w-fit cursor-pointer rounded-sm py-1 text-muted-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    {{ t('work.details') }}<span class="sr-only">: {{ engagement.title }}</span>
                  </summary>
                  <p class="mt-2 text-base">{{ engagement.summary }}</p>
                </details>
              </li>
            </ul>
          </div>

          <div v-if="section.projects.length > 0 || section.ownPlatform" class="mt-8">
            <h4 class="font-semibold">{{ t('work.own') }}</h4>
            <ul class="mt-3 flex flex-col gap-5">
              <li v-for="project in section.projects" :key="project.id">
                <p class="font-medium">{{ projectName(project) }}</p>
                <p class="mt-1">{{ project.summary }}</p>
                <ul class="mt-1 flex flex-wrap gap-x-5 text-sm">
                  <li v-for="link in linksOf(project)" :key="link.url">
                    <a :class="linkClass" class="inline-block py-1" :href="link.url" rel="noopener noreferrer"
                      >{{ t(`work.links.${link.type}`)
                      }}<span class="sr-only">: {{ projectName(project) }}</span></a
                    >
                  </li>
                </ul>
              </li>
              <li v-if="section.ownPlatform">
                <p class="font-medium">{{ t('work.platform.name') }}</p>
                <p class="mt-1">{{ t('work.platform.text') }}</p>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>

    <div class="mt-16 border-t pt-6">
      <h3 class="text-xl font-semibold tracking-tight">{{ t('work.more') }}</h3>
      <ul class="mt-4 flex flex-col gap-2">
        <li v-for="project in further" :key="project.id">
          <span class="font-medium">{{ projectName(project) }}</span>
          <span class="ml-3 text-muted-foreground">{{ project.description }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
