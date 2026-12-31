// SPDX-License-Identifier: Apache-2.0

import type { Ref } from 'vue'
import { byId, type Cv } from '../../shared/cv'

import { groupPresentation, hostingGroupId } from '../../shared/layers'

export function useTechnologies(cv: Readonly<Ref<Cv>> = useCv()) {
  const catalog = computed(() => cv.value.technologies ?? [])
  const hosting = computed(() => (cv.value.hosting_technology_ids ?? []).flatMap((id) => {
    const tool = byId(catalog.value, id)
    return tool ? [tool] : []
  }))
  const hostingGroup = computed(() => byId(cv.value.technology_groups ?? [], hostingGroupId))
  const layers = computed(() => (cv.value.technology_groups ?? []).filter(({ id }) =>
    id !== hostingGroup.value?.id,
  ).map((group) => {
    const tools = catalog.value.filter(({ group_id }) => group_id === group.id)
    return {
      ...group,
      presentation: groupPresentation.get(group.id),
      tiles: tools.filter(({ placement }) => placement === 'featured'),
      also: tools.filter(({ placement }) => placement === 'further').map(({ name }) => name),
    }
  }))
  return { layers, hosting, hostingGroup }
}
