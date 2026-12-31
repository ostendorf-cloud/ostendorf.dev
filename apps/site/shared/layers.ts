// SPDX-License-Identifier: Apache-2.0

// What the home page shows and hides, as ids of the CV data only. Texts come from the CV feeds
// (useCv, useProjects) and from the message files.

export const engagements = [
  'openstack-private-cloud-platform',
  'kubernetes-self-service-automation',
  'vmware-migration-sovereign-cloud',
  'vmware-migration-public-sector',
  'magnum-kubernetes-poc',
  'cluster-api-provider-openstack',
  'kubelet-credential-provider',
] as const

export const previews = ['windkraft', 'cashflut', 'solobill'] as const

export const career = [
  'stackmeister-devops-cloud-engineer',
  'fh-aachen-msc-computer-science',
  'cancom-working-student',
  'fh-aachen-bsc-computer-science',
] as const

type Presentation = 'infrastructure' | 'kubernetes' | 'software' | 'agents'

export const hostingGroupId = '01a2c9a8-fce3-72c1-acd5-64bf6a25509a'

export const groupPresentation = new Map<string, Presentation>([
  ['01a2c9a8-fa01-7226-ab5b-a200db3932d5', 'infrastructure'],
  ['01a2c9a8-fa8d-7529-86e8-4958376feea3', 'kubernetes'],
  ['01a2c9a8-fba5-7280-90eb-b733765dcfe6', 'software'],
  ['01a2c9a8-fc16-771a-a728-7ac64bd30287', 'agents'],
])
