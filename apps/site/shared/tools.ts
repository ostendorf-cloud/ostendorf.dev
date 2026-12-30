// SPDX-License-Identifier: Apache-2.0

export const stackLayers = ['infrastructure', 'kubernetes', 'software', 'agents'] as const
export type StackLayer = (typeof stackLayers)[number]

export interface Tool {
  name: string
  home: string
  logo?: string
  darkLogo?: string
  monochromeLogo?: boolean
}

interface Layer {
  tiles: readonly Tool[]
  also: readonly (string | { de: string; en: string })[]
}

export const tools: Record<StackLayer, Layer> = {
  infrastructure: {
    tiles: [
      { name: 'OpenStack', home: 'https://www.openstack.org/', logo: 'openstack.svg' },
      { name: 'Proxmox', home: 'https://www.proxmox.com/', logo: 'proxmox.svg' },
      { name: 'VMware', home: 'https://www.vmware.com/', logo: 'vmware.png' },
      { name: 'Ceph', home: 'https://ceph.io/', logo: 'ceph.png' },
      { name: 'Linux', home: 'https://kernel.org/', logo: 'linux.svg' },
      { name: 'Windows', home: 'https://www.microsoft.com/windows', logo: 'windows.png' },
      { name: 'macOS', home: 'https://www.apple.com/macos/', logo: 'macos.png' },
      { name: 'OpenTofu', home: 'https://opentofu.org/', logo: 'opentofu.svg' },
      { name: 'Terraform', home: 'https://developer.hashicorp.com/terraform', logo: 'terraform.svg' },
      { name: 'Ansible', home: 'https://www.ansible.com/', logo: 'ansible.svg', darkLogo: 'ansible-dark.svg' },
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
      { name: 'Talos Linux', home: 'https://www.talos.dev/', logo: 'talos.svg' },
      { name: 'k3s', home: 'https://k3s.io/', logo: 'k3s.ico' },
      { name: 'Rancher', home: 'https://www.rancher.com/', logo: 'rancher.png' },
      { name: 'Cilium', home: 'https://cilium.io/', logo: 'cilium.svg' },
      { name: 'SPIFFE', home: 'https://spiffe.io/', logo: 'spiffe.svg' },
      { name: 'SPIRE', home: 'https://spiffe.io/docs/latest/spire-about/', logo: 'spire.svg' },
      { name: 'Helm', home: 'https://helm.sh/', logo: 'helm.svg', darkLogo: 'helm-dark.svg' },
      { name: 'Argo CD', home: 'https://argo-cd.readthedocs.io/', logo: 'argo.svg' },
      { name: 'Flux', home: 'https://fluxcd.io/', logo: 'flux.svg' },
      { name: 'Vault', home: 'https://developer.hashicorp.com/vault', logo: 'vault.svg' },
      { name: 'OpenBao', home: 'https://openbao.org/', logo: 'openbao.svg' },
      { name: 'Harbor', home: 'https://goharbor.io/', logo: 'harbor.svg' },
      { name: 'Prometheus', home: 'https://prometheus.io/', logo: 'prometheus.svg' },
      { name: 'Grafana', home: 'https://grafana.com/', logo: 'grafana.svg' },
    ],
    also: [
      'RKE2', 'kind', 'Fleet', 'Gateway API', 'cert-manager', 'External Secrets', 'Longhorn', 'Loki', 'Traefik',
      'MetalLB', 'CloudNativePG', 'OpenTelemetry', 'Alertmanager', 'ExternalDNS', 'Podman', 'containerd', 'Cosign',
      { de: 'Eigene Operatoren', en: 'Custom operators' },
    ],
  },
  software: {
    tiles: [
      { name: 'Go', home: 'https://go.dev/', logo: 'go.svg' },
      { name: 'TypeScript', home: 'https://www.typescriptlang.org/', logo: 'typescript.svg' },
      { name: 'Vue.js', home: 'https://vuejs.org/', logo: 'vue.svg' },
      { name: 'Nuxt', home: 'https://nuxt.com/', logo: 'nuxt.svg' },
      { name: 'Python', home: 'https://www.python.org/', logo: 'python.svg' },
      { name: 'PostgreSQL', home: 'https://www.postgresql.org/', logo: 'postgresql.png' },
      { name: 'Keycloak', home: 'https://www.keycloak.org/', logo: 'keycloak.svg' },
      { name: 'Docker', home: 'https://www.docker.com/', logo: 'docker.svg', darkLogo: 'docker-dark.svg' },
      { name: 'GitLab', home: 'https://about.gitlab.com/', logo: 'gitlab.png' },
      { name: 'GitHub Actions', home: 'https://github.com/features/actions', logo: 'github-actions.svg', monochromeLogo: true },
      { name: 'Tailwind CSS', home: 'https://tailwindcss.com/', logo: 'tailwind.svg' },
      { name: 'Playwright', home: 'https://playwright.dev/', logo: 'playwright.svg' },
    ],
    also: [
      'Java', 'C++', 'PHP', 'Bash', 'Node.js', { de: 'Valkey und Redis', en: 'Valkey and Redis' }, 'Renovate',
      'MariaDB', { de: 'Passkeys und OIDC', en: 'Passkeys and OIDC' },
    ],
  },
  agents: {
    tiles: [
      { name: 'Claude Code', home: 'https://claude.com/product/claude-code', logo: 'claude-code.svg' },
      { name: 'OpenAI Codex', home: 'https://openai.com/codex/', logo: 'codex.svg', darkLogo: 'codex-dark.svg' },
      { name: 'Antigravity', home: 'https://antigravity.google/', logo: 'antigravity.svg' },
      { name: 'MCP', home: 'https://modelcontextprotocol.io/', logo: 'mcp.svg', darkLogo: 'mcp-dark.svg' },
      { name: 'Gemini', home: 'https://gemini.google.com/', logo: 'gemini.svg' },
      { name: 'Qwen', home: 'https://qwen.ai/', logo: 'qwen.ico' },
      { name: 'GitHub Copilot', home: 'https://github.com/features/copilot', logo: 'copilot.svg', monochromeLogo: true },
      { name: 'n8n', home: 'https://n8n.io/', logo: 'n8n.svg', monochromeLogo: true },
    ],
    also: [
      'Agent Skills', 'AGENTS.md', 'Claude API', 'Hetzner Inference', 'Ollama',
      { de: 'Eigene MCP-Server', en: 'Custom MCP servers' },
      { de: 'KI-Code-Reviews', en: 'AI code reviews' },
      { de: 'Datenschutz bei KI', en: 'Data privacy in AI' },
    ],
  },
}

export const hosting: readonly Tool[] = [
  tools.infrastructure.tiles[0]!,
  { name: 'Hetzner', home: 'https://www.hetzner.com/', logo: 'hetzner.png' },
  { name: 'AWS', home: 'https://aws.amazon.com/', logo: 'aws.svg', darkLogo: 'aws-dark.svg' },
  { name: 'Cloudflare', home: 'https://www.cloudflare.com/', logo: 'cloudflare.png' },
]
