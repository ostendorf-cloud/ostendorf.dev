// SPDX-License-Identifier: Apache-2.0

export const stackLayers = ['infrastructure', 'kubernetes', 'software', 'agents'] as const
export type StackLayer = (typeof stackLayers)[number]

interface Tool {
  name: string
  home: string
  logo?: string
}

interface Layer {
  tiles: readonly Tool[]
  also: readonly (string | { de: string; en: string })[]
}

export const tools: Record<StackLayer, Layer> = {
  infrastructure: {
    tiles: [
      { name: 'OpenStack', home: 'https://www.openstack.org/', logo: 'openstack.svg' },
      { name: 'Proxmox', home: 'https://www.proxmox.com/' },
      { name: 'VMware', home: 'https://www.vmware.com/' },
      { name: 'Ceph', home: 'https://ceph.io/', logo: 'ceph.png' },
      { name: 'Linux', home: 'https://kernel.org/', logo: 'linux.svg' },
      { name: 'Windows', home: 'https://www.microsoft.com/windows' },
      { name: 'macOS', home: 'https://www.apple.com/macos/' },
      { name: 'OpenTofu', home: 'https://opentofu.org/', logo: 'opentofu.svg' },
      { name: 'Terraform', home: 'https://developer.hashicorp.com/terraform' },
      { name: 'Ansible', home: 'https://www.ansible.com/' },
    ],
    also: [
      'Kolla-Ansible', 'KubeVirt', 'PowerShell', 'Debian', 'Ubuntu', 'cloud-init', 'KVM/libvirt', 'Windows Server',
      { de: 'S3-Speicher', en: 'S3 storage' }, 'nginx', 'HAProxy',
      { de: 'VLAN und Routing', en: 'VLANs and routing' },
      { de: 'Backup und Wiederherstellung', en: 'Backup and recovery' }, 'UniFi',
    ],
  },
  kubernetes: {
    tiles: [
      { name: 'Kubernetes', home: 'https://kubernetes.io/', logo: 'kubernetes.svg' },
      { name: 'Cluster API', home: 'https://cluster-api.sigs.k8s.io/', logo: 'cluster-api.svg' },
      { name: 'Talos Linux', home: 'https://www.talos.dev/' },
      { name: 'k3s', home: 'https://k3s.io/' },
      { name: 'Rancher', home: 'https://www.rancher.com/' },
      { name: 'Cilium', home: 'https://cilium.io/', logo: 'cilium.svg' },
      { name: 'Helm', home: 'https://helm.sh/', logo: 'helm.svg' },
      { name: 'Argo CD', home: 'https://argo-cd.readthedocs.io/', logo: 'argo.svg' },
      { name: 'Flux', home: 'https://fluxcd.io/', logo: 'flux.svg' },
      { name: 'Vault', home: 'https://developer.hashicorp.com/vault' },
      { name: 'OpenBao', home: 'https://openbao.org/', logo: 'openbao.svg' },
      { name: 'Harbor', home: 'https://goharbor.io/', logo: 'harbor.svg' },
      { name: 'Prometheus', home: 'https://prometheus.io/', logo: 'prometheus.svg' },
      { name: 'Grafana', home: 'https://grafana.com/' },
    ],
    also: [
      'RKE2', 'kind', 'Fleet', 'Gateway API', 'cert-manager', 'External Secrets', 'Longhorn', 'Loki', 'Traefik',
      'MetalLB', 'CloudNativePG', 'OpenTelemetry', 'Alertmanager', 'ExternalDNS', 'Podman', 'containerd', 'Cosign',
      { de: 'Eigene Operatoren', en: 'Custom operators' },
    ],
  },
  software: {
    tiles: [
      { name: 'Go', home: 'https://go.dev/' },
      { name: 'TypeScript', home: 'https://www.typescriptlang.org/', logo: 'typescript.svg' },
      { name: 'Vue.js', home: 'https://vuejs.org/', logo: 'vue.svg' },
      { name: 'Nuxt', home: 'https://nuxt.com/' },
      { name: 'Python', home: 'https://www.python.org/', logo: 'python.svg' },
      { name: 'PostgreSQL', home: 'https://www.postgresql.org/' },
      { name: 'Keycloak', home: 'https://www.keycloak.org/', logo: 'keycloak.svg' },
      { name: 'Docker', home: 'https://www.docker.com/' },
      { name: 'GitLab', home: 'https://about.gitlab.com/' },
      { name: 'GitHub Actions', home: 'https://github.com/features/actions' },
      { name: 'Tailwind CSS', home: 'https://tailwindcss.com/' },
      { name: 'Playwright', home: 'https://playwright.dev/' },
    ],
    also: [
      'Java', 'C++', 'PHP', 'Bash', 'Node.js', { de: 'Valkey und Redis', en: 'Valkey and Redis' }, 'Renovate',
      'MariaDB', { de: 'Passkeys und OIDC', en: 'Passkeys and OIDC' },
    ],
  },
  agents: {
    tiles: [
      { name: 'Claude Code', home: 'https://claude.com/product/claude-code' },
      { name: 'OpenAI Codex', home: 'https://openai.com/codex/' },
      { name: 'Antigravity', home: 'https://antigravity.google/' },
      { name: 'MCP', home: 'https://modelcontextprotocol.io/' },
      { name: 'Gemini', home: 'https://gemini.google.com/' },
      { name: 'Qwen', home: 'https://qwen.ai/' },
      { name: 'GitHub Copilot', home: 'https://github.com/features/copilot' },
      { name: 'n8n', home: 'https://n8n.io/' },
    ],
    also: [
      'Agent Skills', 'AGENTS.md', 'Claude API', 'Hetzner Inference', 'Ollama',
      { de: 'Eigene MCP-Server', en: 'Custom MCP servers' },
      { de: 'KI-Code-Reviews', en: 'AI code reviews' },
      { de: 'Datenschutz bei KI', en: 'Data privacy in AI' },
    ],
  },
}

export const hosting = [
  tools.infrastructure.tiles[0]!,
  { name: 'Hetzner', home: 'https://www.hetzner.com/' },
  { name: 'AWS', home: 'https://aws.amazon.com/' },
  { name: 'Cloudflare', home: 'https://www.cloudflare.com/' },
]
