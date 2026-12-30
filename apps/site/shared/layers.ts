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

export const experienceEngagements: Partial<Record<string, readonly (typeof engagements)[number][]>> = {
  'stackmeister-devops-cloud-engineer': [
    'openstack-private-cloud-platform',
    'magnum-kubernetes-poc',
    'vmware-migration-public-sector',
    'vmware-migration-sovereign-cloud',
  ],
  'cancom-working-student': [
    'kubernetes-self-service-automation',
    'cluster-api-provider-openstack',
    'kubelet-credential-provider',
  ],
}

export const engagementTechnologies: Record<(typeof engagements)[number], readonly string[]> = {
  'openstack-private-cloud-platform': ['OpenStack', 'Ansible', 'CI/CD'],
  'kubernetes-self-service-automation': ['Cluster API', 'OpenTofu', 'Grafana'],
  'vmware-migration-public-sector': ['OpenTofu', 'Ansible'],
  'vmware-migration-sovereign-cloud': ['OpenTofu', 'Ansible', 'VMware'],
  'magnum-kubernetes-poc': ['Magnum', 'Cluster API'],
  'cluster-api-provider-openstack': ['Go', 'Cluster API'],
  'kubelet-credential-provider': ['Go', 'Vault', 'Harbor'],
}
