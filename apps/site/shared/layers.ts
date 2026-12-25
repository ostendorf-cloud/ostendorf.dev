// SPDX-License-Identifier: Apache-2.0

// What the page shows, as ids of the CV copy only. The texts come from the copy (useCv) and from
// the message files.

export const layers = [
  { id: 'agents', engagements: [], projects: ['windkraft', 'skills'] },
  {
    id: 'software',
    engagements: ['kubelet-credential-provider'],
    projects: ['static-server', 'burnlink', 'qarr', 'cv'],
  },
  {
    id: 'kubernetes',
    engagements: ['magnum-kubernetes-poc', 'cluster-api-provider-openstack'],
    projects: [],
    /** The own platform is a text of this site and no project of the CV. */
    ownPlatform: true,
  },
  {
    id: 'cloud',
    engagements: [
      'openstack-private-cloud-platform',
      'vmware-migration-public-sector',
      'vmware-migration-sovereign-cloud',
    ],
    projects: [],
  },
  { id: 'automation', engagements: ['kubernetes-self-service-automation'], projects: ['release-me'] },
] as const

export type LayerId = (typeof layers)[number]['id']

/** The plain list below the layers. */
export const furtherProjects = [
  'ui',
  'gitcd',
  'workflows',
  'wishlist',
  'calbridge',
  'homebrew-tap',
  'ostendorf-tech',
  'simon-ostendorf-de',
] as const

export const positions = [
  'stackmeister-devops-cloud-engineer',
  'cancom-working-student',
  'cancom-internship-semester',
  'cancom-working-student-2022',
] as const

export const degrees = ['fh-aachen-msc-computer-science', 'fh-aachen-bsc-computer-science'] as const
