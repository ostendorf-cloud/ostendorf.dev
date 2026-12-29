// SPDX-License-Identifier: Apache-2.0

import type { Skill } from './cv'

// The skill id and default name come from the CV feed. See logos.md for icon sources.
export interface ToolEntry {
  skill: string
  nameOverride?: string
  home: string
  icon?: string
}

export interface Tool extends ToolEntry {
  name: string
}

export const tools: ToolEntry[] = [
  { skill: 'openstack', home: 'https://www.openstack.org', icon: 'openstack.svg' },
  { skill: 'kubernetes', home: 'https://kubernetes.io', icon: 'kubernetes.svg' },
  { skill: 'talos-linux', home: 'https://www.talos.dev', icon: 'talos.svg' },
  { skill: 'cilium', home: 'https://cilium.io', icon: 'cilium.svg' },
  { skill: 'ceph', home: 'https://ceph.io', icon: 'ceph.svg' },
  { skill: 'helm-charts', home: 'https://helm.sh', icon: 'helm.svg' },
  { skill: 'flux', home: 'https://fluxcd.io', icon: 'flux.svg' },
  { skill: 'rancher', home: 'https://www.rancher.com', icon: 'rancher.svg' },
  { skill: 'proxmox', home: 'https://www.proxmox.com', icon: 'proxmox.svg' },
  { skill: 'vmware', nameOverride: 'VMware', home: 'https://www.vmware.com', icon: 'vmware.svg' },
  { skill: 'opentofu', nameOverride: 'OpenTofu', home: 'https://opentofu.org', icon: 'opentofu.svg' },
  { skill: 'ansible', home: 'https://www.ansible.com', icon: 'ansible.svg' },
  { skill: 'gitlab', home: 'https://about.gitlab.com', icon: 'gitlab.svg' },
  { skill: 'github-actions', home: 'https://github.com/features/actions', icon: 'githubactions.svg' },
  { skill: 'renovate', home: 'https://docs.renovatebot.com', icon: 'renovate.svg' },
  { skill: 'prometheus', home: 'https://prometheus.io', icon: 'prometheus.svg' },
  { skill: 'grafana', home: 'https://grafana.com', icon: 'grafana.svg' },
  { skill: 'openbao', home: 'https://openbao.org', icon: 'openbao.svg' },
  { skill: 'keycloak', home: 'https://www.keycloak.org', icon: 'keycloak.svg' },
  { skill: 'harbor', home: 'https://goharbor.io', icon: 'harbor.svg' },
  { skill: 'go', home: 'https://go.dev', icon: 'go.svg' },
  { skill: 'typescript', home: 'https://www.typescriptlang.org', icon: 'typescript.svg' },
  { skill: 'vue-js', home: 'https://vuejs.org', icon: 'vuedotjs.svg' },
  { skill: 'nuxt', home: 'https://nuxt.com', icon: 'nuxt.svg' },
  { skill: 'python', home: 'https://www.python.org', icon: 'python.svg' },
  { skill: 'postgresql', home: 'https://www.postgresql.org', icon: 'postgresql.svg' },
  { skill: 'docker', home: 'https://www.docker.com', icon: 'docker.svg' },
  { skill: 'linux', home: 'https://www.kernel.org', icon: 'linux.svg' },
  { skill: 'cloudflare', home: 'https://www.cloudflare.com', icon: 'cloudflare.svg' },
  { skill: 'ai-coding-agents', nameOverride: 'Claude', home: 'https://claude.com', icon: 'claude.svg' },
]

/** Resolves tool tiles against the available CV skills, skipping any skill missing from the feed. */
export function resolveTools(skills: readonly Skill[]): Tool[] {
  const bySkill = new Map(skills.map((skill) => [skill.id, skill.name]))
  const resolved: Tool[] = []
  for (const entry of tools) {
    const skillName = bySkill.get(entry.skill)
    if (skillName === undefined) continue
    resolved.push({
      ...entry,
      name: entry.nameOverride ?? skillName,
    })
  }
  return resolved
}
