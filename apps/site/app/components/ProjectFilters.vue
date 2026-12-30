<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import {
  visibleTechnologies,
  type FacetGroup,
  type FacetOption,
  type ProjectFacets,
  type ProjectQuery,
} from '../../shared/projects'

// The filter groups of the project list. The page shows them beside the cards, the drawer on a phone.
const props = defineProps<{ facets: ProjectFacets; query: ProjectQuery }>()
const emit = defineEmits<{ toggle: [group: FacetGroup, value: string] }>()
const { t, te } = useI18n()
const id = useId()

const expanded = ref(false)
// A technology that was chosen stays in the short list, so clearing its box does not remove the box
// that has the focus.
const kept = ref<string[]>([])
watch(
  () => props.query.technology,
  (chosen) => {
    kept.value = [...new Set([...kept.value, ...chosen])]
  },
  { immediate: true },
)
const technologies = computed(() => visibleTechnologies(props.facets.technology, kept.value, expanded.value))

// A value can hold a space, and a reference to an id ends at one.
const boxId = (group: FacetGroup, value: string) => `${id}-${group}-${encodeURIComponent(value)}`

const label = (key: string, value: string) => (te(key) ? t(key) : value.replaceAll('_', ' '))
const groups = computed(() => {
  const groups: { name: FacetGroup; title: string; options: FacetOption[] }[] = [
    { name: 'category', title: t('projects.filters.category'), options: props.facets.category },
    {
      name: 'status',
      title: t('projects.filters.status'),
      options: props.facets.status.map((option) => ({
        ...option,
        label: label(`projects.states.${option.value}`, option.value),
      })),
    },
    {
      name: 'license',
      title: t('projects.filters.license'),
      options: props.facets.license.map((option) => ({
        ...option,
        label: label(`projects.licenseKinds.${option.value}`, option.value),
      })),
    },
  ]
  return groups.filter((group) => group.name !== 'status'
    || props.query.status.length > 0
    || group.options.filter((option) => option.count > 0).length > 1)
})
</script>

<template>
  <div class="flex flex-col gap-8">
    <fieldset v-for="group in groups" :key="group.name" class="min-w-0">
      <legend class="mb-2 font-semibold">{{ group.title }}</legend>
      <div v-for="option in group.options" :key="option.value" class="flex items-center gap-3">
        <!-- The box reads its label once. The reference keeps the name true when the count changes. -->
        <UiCheckbox
          :id="boxId(group.name, option.value)"
          :aria-labelledby="`${boxId(group.name, option.value)}-label`"
          :model-value="query[group.name].includes(option.value)"
          @update:model-value="emit('toggle', group.name, option.value)"
        />
        <UiLabel
          :id="`${boxId(group.name, option.value)}-label`"
          :for="boxId(group.name, option.value)"
          class="min-h-11 min-w-0 flex-1 cursor-pointer justify-between font-normal lg:min-h-8"
        >
          <span
            class="min-w-0"
            :class="{ 'project-category': group.name === 'category' }"
            :data-category="group.name === 'category' ? option.value : undefined"
          >{{ option.label }}</span>
          <span class="text-muted-foreground tabular-nums">{{ option.count }}</span>
        </UiLabel>
      </div>
    </fieldset>
    <fieldset class="min-w-0">
      <legend class="mb-2 font-semibold">{{ t('projects.filters.technology') }}</legend>
      <div class="project-technology-options">
        <label v-for="option in technologies.shown" :key="option.value" class="project-technology-option">
          <input
            type="checkbox"
            :checked="query.technology.includes(option.value)"
            @change="emit('toggle', 'technology', option.value)"
          />
          <span>{{ option.label }} <small>{{ option.count }}</small></span>
        </label>
      </div>
      <UiButton
        v-if="expanded || technologies.hiddenCount > 0"
        variant="link"
        class="h-11 px-0 lg:h-8"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{
          expanded
            ? t('projects.filters.showFewer')
            : t('projects.filters.showAll', { count: facets.technology.length })
        }}
      </UiButton>
    </fieldset>
  </div>
</template>
