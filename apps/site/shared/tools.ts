// SPDX-License-Identifier: Apache-2.0

import type { Skill } from './cv'
import { toolMarks } from './tool-marks'

export const stackLayers = ['infrastructure', 'kubernetes', 'software', 'agents'] as const

interface ToolEntry {
  skill: string
  layer: (typeof stackLayers)[number]
  home: string
  nameOverride?: string
  mark?: keyof typeof toolMarks
}

export const tools: readonly ToolEntry[] = [
  { skill: 'openstack', layer: 'infrastructure', home: 'https://openstack.org', mark: 'openstack' },
  { skill: 'ceph', layer: 'infrastructure', home: 'https://ceph.io', mark: 'ceph' },
  { skill: 'proxmox', layer: 'infrastructure', home: 'https://proxmox.com', mark: 'proxmox' },
  { skill: 'vmware', layer: 'infrastructure', home: 'https://vmware.com', nameOverride: 'VMware', mark: 'vmware' },
  { skill: 'linux', layer: 'infrastructure', home: 'https://kernel.org', mark: 'linux' },
  { skill: 'opentofu', layer: 'infrastructure', home: 'https://opentofu.org', nameOverride: 'OpenTofu', mark: 'opentofu' },
  { skill: 'ansible', layer: 'infrastructure', home: 'https://ansible.com', mark: 'ansible' },
  { skill: 'kubernetes', layer: 'kubernetes', home: 'https://kubernetes.io', mark: 'kubernetes' },
  { skill: 'talos-linux', layer: 'kubernetes', home: 'https://talos.dev', mark: 'talos-linux' },
  { skill: 'cilium', layer: 'kubernetes', home: 'https://cilium.io', mark: 'cilium' },
  { skill: 'helm-charts', layer: 'kubernetes', home: 'https://helm.sh', nameOverride: 'Helm', mark: 'helm-charts' },
  { skill: 'flux', layer: 'kubernetes', home: 'https://fluxcd.io', mark: 'flux' },
  { skill: 'rancher', layer: 'kubernetes', home: 'https://rancher.com', mark: 'rancher' },
  { skill: 'docker', layer: 'kubernetes', home: 'https://docker.com', mark: 'docker' },
  { skill: 'openbao', layer: 'kubernetes', home: 'https://openbao.org', mark: 'openbao' },
  { skill: 'harbor', layer: 'kubernetes', home: 'https://goharbor.io', mark: 'harbor' },
  { skill: 'prometheus', layer: 'kubernetes', home: 'https://prometheus.io', mark: 'prometheus' },
  { skill: 'grafana', layer: 'kubernetes', home: 'https://grafana.com', mark: 'grafana' },
  { skill: 'go', layer: 'software', home: 'https://go.dev', mark: 'go' },
  { skill: 'typescript', layer: 'software', home: 'https://typescriptlang.org', mark: 'typescript' },
  { skill: 'vue-js', layer: 'software', home: 'https://vuejs.org', mark: 'vue-js' },
  { skill: 'nuxt', layer: 'software', home: 'https://nuxt.com', mark: 'nuxt' },
  { skill: 'python', layer: 'software', home: 'https://python.org', mark: 'python' },
  { skill: 'postgresql', layer: 'software', home: 'https://postgresql.org', mark: 'postgresql' },
  { skill: 'keycloak', layer: 'software', home: 'https://keycloak.org', mark: 'keycloak' },
  { skill: 'gitlab', layer: 'software', home: 'https://gitlab.com', mark: 'gitlab' },
  { skill: 'github-actions', layer: 'software', home: 'https://github.com/features/actions', mark: 'github-actions' },
  { skill: 'renovate', layer: 'software', home: 'https://docs.renovatebot.com', mark: 'renovate' },
  { skill: 'cloudflare', layer: 'software', home: 'https://cloudflare.com', mark: 'cloudflare' },
  { skill: 'ai-coding-agents', layer: 'agents', home: 'https://claude.com', nameOverride: 'Claude', mark: 'ai-coding-agents' },
]

export function resolveTools(skills: readonly Skill[], entries = tools) {
  const bySkill = new Map(skills.map((skill) => [skill.id, skill.name]))
  return entries.flatMap(({ skill, layer, home, nameOverride, mark }) => {
    const name = bySkill.get(skill)
    return name === undefined ? [] : [{ skill, layer, home, name: nameOverride ?? name, mark: mark ? toolMarks[mark] : undefined }]
  })
}
