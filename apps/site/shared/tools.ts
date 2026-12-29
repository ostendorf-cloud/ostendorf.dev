// SPDX-License-Identifier: Apache-2.0

import type { Skill } from './cv'

// The tiles of the tools. `skill` is the id of the skill in the CV feed. A tile appears when its
// skill is in the CV data and takes its name from there, unless `nameOverride` gives a shorter
// label. A tile has a logo only when the rules of its owner allow this use without asking: see
// logos.md, which names source and rule of every tool.

export interface ToolLogo {
  src: string
  home: string
}

export interface ToolEntry {
  skill: string
  nameOverride?: string
  logo?: ToolLogo
}

export interface Tool {
  skill: string
  name: string
  logo?: ToolLogo
}

export const tools: ToolEntry[] = [
  { skill: 'openstack', logo: { src: '/logos/openstack.svg', home: 'https://www.openstack.org' } },
  { skill: 'kubernetes', logo: { src: '/logos/kubernetes.svg', home: 'https://kubernetes.io' } },
  { skill: 'talos-linux' },
  { skill: 'cilium', logo: { src: '/logos/cilium.svg', home: 'https://cilium.io' } },
  { skill: 'ceph', logo: { src: '/logos/ceph.png', home: 'https://ceph.io' } },
  { skill: 'helm-charts', logo: { src: '/logos/helm.svg', home: 'https://helm.sh' } },
  { skill: 'flux', logo: { src: '/logos/flux.svg', home: 'https://fluxcd.io' } },
  { skill: 'rancher' },
  { skill: 'proxmox' },
  { skill: 'vmware', nameOverride: 'VMware' },
  { skill: 'opentofu', nameOverride: 'OpenTofu', logo: { src: '/logos/opentofu.svg', home: 'https://opentofu.org' } },
  { skill: 'ansible' },
  { skill: 'gitlab' },
  { skill: 'github-actions' },
  { skill: 'renovate' },
  { skill: 'prometheus', logo: { src: '/logos/prometheus.svg', home: 'https://prometheus.io' } },
  { skill: 'grafana' },
  { skill: 'openbao', logo: { src: '/logos/openbao.svg', home: 'https://openbao.org' } },
  { skill: 'keycloak', logo: { src: '/logos/keycloak.svg', home: 'https://www.keycloak.org' } },
  { skill: 'harbor', logo: { src: '/logos/harbor.svg', home: 'https://goharbor.io' } },
  { skill: 'go' },
  { skill: 'typescript', logo: { src: '/logos/typescript.svg', home: 'https://www.typescriptlang.org' } },
  { skill: 'vue-js', logo: { src: '/logos/vue.svg', home: 'https://vuejs.org' } },
  { skill: 'nuxt' },
  { skill: 'python', logo: { src: '/logos/python.svg', home: 'https://www.python.org' } },
  { skill: 'postgresql' },
  { skill: 'docker' },
  { skill: 'linux', logo: { src: '/logos/linux.svg', home: 'https://www.kernel.org' } },
  { skill: 'cloudflare' },
  { skill: 'ai-coding-agents', nameOverride: 'Claude' },
]

/** Resolves tool tiles against the available CV skills, skipping any skill missing from the feed. */
export function resolveTools(skills: readonly Skill[]): Tool[] {
  const bySkill = new Map(skills.map((skill) => [skill.id, skill.name]))
  const resolved: Tool[] = []
  for (const entry of tools) {
    const skillName = bySkill.get(entry.skill)
    if (skillName === undefined) continue
    resolved.push({
      skill: entry.skill,
      name: entry.nameOverride ?? skillName,
      logo: entry.logo,
    })
  }
  return resolved
}
