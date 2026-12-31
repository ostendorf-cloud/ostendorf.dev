// SPDX-License-Identifier: Apache-2.0

import type { Ref } from 'vue'
import { byId, type Cv } from '../../shared/cv'

type Presentation = 'infrastructure' | 'kubernetes' | 'software' | 'agents'

const hostingGroupId = '01a2c9a8-fce3-72c1-acd5-64bf6a25509a'

const groupPresentation = new Map<string, Presentation>([
  ['01a2c9a8-fa01-7226-ab5b-a200db3932d5', 'infrastructure'],
  ['01a2c9a8-fa8d-7529-86e8-4958376feea3', 'kubernetes'],
  ['01a2c9a8-fba5-7280-90eb-b733765dcfe6', 'software'],
  ['01a2c9a8-fc16-771a-a728-7ac64bd30287', 'agents'],
])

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
