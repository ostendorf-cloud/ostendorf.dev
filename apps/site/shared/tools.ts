// SPDX-License-Identifier: Apache-2.0

// The tiles of the tools, in three rows. `skill` is the id of the skill in the CV copy. A tile has a
// logo only when the rules of its owner allow this use without asking: see logos.md, which names
// source and rule of every tool. A logo is the unchanged official file in public/logos, and its
// tile links to the home page of the project, as several of these rules ask.

export interface Tool {
  skill: string
  name: string
  logo?: { src: string; home: string }
}

export const toolRows: Tool[][] = [
  [
    { skill: 'openstack', name: 'OpenStack', logo: { src: '/logos/openstack.svg', home: 'https://www.openstack.org' } },
    { skill: 'kubernetes', name: 'Kubernetes', logo: { src: '/logos/kubernetes.svg', home: 'https://kubernetes.io' } },
    { skill: 'talos-linux', name: 'Talos Linux' },
    { skill: 'cilium', name: 'Cilium', logo: { src: '/logos/cilium.svg', home: 'https://cilium.io' } },
    { skill: 'ceph', name: 'Ceph', logo: { src: '/logos/ceph.png', home: 'https://ceph.io' } },
    { skill: 'helm-charts', name: 'Helm', logo: { src: '/logos/helm.svg', home: 'https://helm.sh' } },
    { skill: 'flux', name: 'Flux', logo: { src: '/logos/flux.svg', home: 'https://fluxcd.io' } },
    { skill: 'rancher', name: 'Rancher' },
    { skill: 'proxmox', name: 'Proxmox' },
    { skill: 'vmware', name: 'VMware' },
  ],
  [
    { skill: 'opentofu', name: 'OpenTofu', logo: { src: '/logos/opentofu.svg', home: 'https://opentofu.org' } },
    { skill: 'ansible', name: 'Ansible' },
    { skill: 'gitlab', name: 'GitLab' },
    { skill: 'github-actions', name: 'GitHub Actions' },
    { skill: 'renovate', name: 'Renovate' },
    { skill: 'prometheus', name: 'Prometheus', logo: { src: '/logos/prometheus.svg', home: 'https://prometheus.io' } },
    { skill: 'grafana', name: 'Grafana' },
    { skill: 'openbao', name: 'OpenBao', logo: { src: '/logos/openbao.svg', home: 'https://openbao.org' } },
    { skill: 'keycloak', name: 'Keycloak', logo: { src: '/logos/keycloak.svg', home: 'https://www.keycloak.org' } },
    { skill: 'harbor', name: 'Harbor', logo: { src: '/logos/harbor.svg', home: 'https://goharbor.io' } },
  ],
  [
    { skill: 'go', name: 'Go' },
    { skill: 'typescript', name: 'TypeScript', logo: { src: '/logos/typescript.svg', home: 'https://www.typescriptlang.org' } },
    { skill: 'vue-js', name: 'Vue.js', logo: { src: '/logos/vue.svg', home: 'https://vuejs.org' } },
    { skill: 'nuxt', name: 'Nuxt' },
    { skill: 'python', name: 'Python', logo: { src: '/logos/python.svg', home: 'https://www.python.org' } },
    { skill: 'postgresql', name: 'PostgreSQL' },
    { skill: 'docker', name: 'Docker' },
    { skill: 'linux', name: 'Linux', logo: { src: '/logos/linux.svg', home: 'https://www.kernel.org' } },
    { skill: 'cloudflare', name: 'Cloudflare' },
    { skill: 'ai-coding-agents', name: 'Claude' },
  ],
]
