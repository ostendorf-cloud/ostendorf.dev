// SPDX-License-Identifier: Apache-2.0

// What the home page shows and hides, as ids of the CV data only. Texts come from the CV feeds
// (useCv, useProjects) and from the message files.

export const engagements = [
  'openstack-private-cloud-platform',
  'kubernetes-self-service-automation',
  'vmware-migration-public-sector',
  'vmware-migration-sovereign-cloud',
  'magnum-kubernetes-poc',
  'cluster-api-provider-openstack',
  'kubelet-credential-provider',
] as const

export const previews = [
  'windkraft',
  'wishlist',
  'solobill',
  'qarr',
  'burnlink',
  'static-server',
  'release-me',
  'skills',
  'ostendorf-tech',
  'simon-ostendorf-de',
  'calbridge',
] as const

export const repositories = ['ui', 'gitcd', 'cv'] as const

// Stations and degrees left out of the career section on ostendorf.dev. New entries in cv appear
// automatically without a site release.
export const hiddenExperience: readonly string[] = [
  'self-employed-event-technician',
  'fh-tutor-math-precourse-2022',
  'fh-tutor-hoehere-mathematik-2',
  'fh-tutor-informatik-grundlagen',
  'fh-tutor-hoehere-mathematik-1',
  'fh-tutor-math-precourse-2021',
]

export const hiddenEducation: readonly string[] = ['goethe-gymnasium-abitur']
