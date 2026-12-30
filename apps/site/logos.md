# Tool logos

Which tool of the home page has a logo, and why. Rule of the site: a logo is shown in its original
colors only where the rules of its owner allow this use without asking. Where they need a
permission or are unclear, the tile shows the name alone. The rules were read on 2026-12-25. This is
not legal advice.

- A logo is the official file in `public/logos`, unchanged. Never recolor, crop or redraw one.
- A tile with a logo links to the home page of the project.
- The logo stands on a white square in both themes.
- Read the rules of the owner again before you add or replace a logo, and update this list. The test
  `tests/content.test.ts` compares the checksums.

| Tool | Logo | Rule | What the rule says |
|---|---|---|---|
| OpenStack | shown | https://openinfra.org/legal/trademark-policy/ | The standard logos need no license for nominative use and to show support, less prominent than the own brand, not for a commercial product. |
| Kubernetes | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Talos Linux | name only | https://www.siderolabs.com/ | Unclear: no brand or trademark rules found (brand pages answer 404). |
| Cilium | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Ceph | shown | https://ceph.io/assets/pdfs/ceph-trademark-policy-march-2026.pdf | No permission needed to link to the Ceph website with the official logo, not more prominent than the own brand. |
| Helm | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Flux | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Rancher | name only | https://www.rancher.com/brand-guidelines | Unclear: the page says how the logos look, not who may use them without asking. |
| Proxmox | name only | https://www.proxmox.com/en/about/company-details/media-kit | Linking with the logo is allowed, but the brand guideline of 2026 (page 10) sets a minimum width on screens of 400 px for the logos of the pack, which a tile cannot meet. The pack has no symbol alone. |
| VMware | name only | https://www.broadcom.com/company/logo-request | Needs a request and accepted terms. |
| OpenTofu | shown | https://github.com/opentofu/brand-artifacts/blob/main/LICENSE | Its marks fall under the Linux Foundation policy: a logo may link to the home page of the project. No color variations. |
| Ansible | name only | https://www.redhat.com/en/about/trademark-guidelines-and-policies | Logos need a written agreement. |
| GitLab | name only | https://about.gitlab.com/handbook/marketing/brand-and-product-marketing/brand/brand-activation/trademark-guidelines/ | Use of the logos is not permitted. |
| GitHub Actions | name only | https://brand.github.com/foundations/logo | Unclear: Actions has no logo there, and GitHub asks for permission for its artwork. |
| Renovate | name only | https://docs.renovatebot.com/logo-brand-guidelines/ | Only the uses the page lists. |
| Prometheus | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Grafana | name only | https://grafana.com/trademark-policy/ | Websites need written permission. |
| OpenBao | shown | https://lfprojects.org/policies/trademark-policy/ | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Keycloak | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Harbor | shown | https://www.linuxfoundation.org/legal/trademark-usage | A logo may link to the home page of the project, in its official version and colors. No color variations. |
| Go | name only | https://go.dev/brand | The logo needs permission. |
| TypeScript | shown | https://www.typescriptlang.org/branding/ | The blue mark is for general marketing for yourself. Its shape is not changed. |
| Vue.js | shown | https://github.com/vuejs/art#readme | Allowed to illustrate professional expertise on portfolios and personal websites. CC BY-NC-SA 4.0, designed by Evan You. |
| Nuxt | name only | https://nuxt.com/design-kit | Unclear: the page offers the files for Nuxt surfaces and does not say who else may use them. |
| Python | shown | https://www.python.org/psf/trademarks/ | The unaltered logo may say that software is written in Python, without approval. |
| PostgreSQL | name only | https://www.postgresql.org/about/policies/trademarks/ | The uses without approval cover the name, not the logo. |
| Docker | name only | https://www.docker.com/legal/trademark-guidelines/ | The logo needs authorization. |
| Linux | shown | https://kernel.org/doc/Documentation/images/COPYING-logo | Freely usable with acknowledgment of Larry Ewing, Garrett LeSage and IFo Hancroft. |
| Cloudflare | name only | https://www.cloudflare.com/trademark/ | The logos need written permission. |
| Claude | name only | https://www.anthropic.com/legal/trademark-guidelines | Only in materials approved beforehand. |

## Files

| File | Source | SHA-256 |
|---|---|---|
| `openstack.svg` | https://www.openstack.org/brand/openstack-logo/ (Logo Mark) | `6cb72c01d77f4df5093e5fce09901bc5e92ecde651f4ee253820e06d0e3c48ed` |
| `kubernetes.svg` | https://github.com/cncf/artwork (`61532d8`) | `ff5427cfeeff39e82834ab1b4fe3ed61fc08596225a17eed56adc04f7cc1f712` |
| `cilium.svg` | https://github.com/cncf/artwork (`61532d8`) | `b36a549db4a7b2a00a916b080cee8cee2f6ab59f76b91d8146ac9870e623cc67` |
| `ceph.png` | https://ceph.io/en/logos/ | `9bb056900fb6f29ed56eddb94a64c2ff29ab1a0f4aefb12331b8f90f92096a78` |
| `helm.svg` | https://github.com/cncf/artwork (`61532d8`) | `ad04fbc7841a55023ad7806aa133a86ebd0aab21c2179be97f9048617138e7b1` |
| `flux.svg` | https://github.com/cncf/artwork (`61532d8`) | `510f51528a81ae0e317ce0634af369dad864667162707618712f2c1ad92d3165` |
| `opentofu.svg` | https://github.com/cncf/artwork (`61532d8`) | `8bbde074dfc2b0e31461a10a7a08ad6c43b3273f5fc3fc334459ee4c54570ec8` |
| `prometheus.svg` | https://github.com/cncf/artwork (`61532d8`) | `a96d48cc7f1c91de940dacbf30581850fd2c0ed4afaf1b0b94fb86eb1d0aef6e` |
| `openbao.svg` | https://github.com/openbao/artwork (`2387118`) | `f7cef8efbaa5b5b2243c8725070eb70622e9e1e97b4b4b1444d272a9f72b8941` |
| `keycloak.svg` | https://github.com/cncf/artwork (`61532d8`) | `488472bcd75c7cfe6442c8f2248cf0d7cb57d3faed00be9b59e1744a8cbd2ad2` |
| `harbor.svg` | https://github.com/cncf/artwork (`61532d8`) | `874d9348f306fddadc620f3029ab62545ac1054c53f7acf41e4b862a123d8391` |
| `typescript.svg` | https://www.typescriptlang.org/branding/typescript-design-assets.zip (`ts-logo-128.svg`) | `25e995fa85ae9ff6b5749f4ffeb21b2fe71d74e9b8d8db8eac4b9732cd9ef287` |
| `vue.svg` | https://github.com/vuejs/art (`366e8fa`, `logo.svg`) | `2367ae20c4a1fe95fea9b03def3b11097bcebaf60ebb744eb96667990599153a` |
| `python.svg` | https://www.python.org/community/logos/ (`python-logo-only.svg`) | `baec8662a1461c2cacc326b54d2727cb2f1ce07ba02d00f5b826d035104f649f` |
| `linux.svg` | https://github.com/torvalds/linux/blob/master/Documentation/images/logo.svg | `a31038faddfc457ada7948ab18c5cd8bad68863f5520144d5cbed5acb84f7b33` |

## Additional tiles

| Tool | Logo | Rule or source |
|---|---|---|
| Cluster API | shown | The official Kubernetes project artwork under the [Linux Foundation trademark policy](https://www.linuxfoundation.org/legal/trademark-usage). The tile links to the project. |
| Argo CD | shown | CNCF artwork under the same policy. The tile links to the project. |
| Windows, macOS, Terraform, k3s, Vault, Tailwind CSS and Playwright | name only | The available artwork or brand rules did not establish permission for this use. |
| Claude Code, OpenAI Codex, Antigravity, MCP, Gemini and Qwen | name only | The accepted logo files or permission for these portfolio tiles could not be established. |
| GitHub Copilot | name only | [GitHub brand guidelines](https://brand.github.com/foundations/logo). GitHub retired the standalone mark and restricts use of its marks. |
| n8n | name only | The [n8n brand system](https://guidelines.n8n.design/logo) describes presentation. Permission for this use was unclear. |
| Hetzner, AWS and Cloudflare | name only | Permission for these provider tiles could not be established. |

| File | Source | SHA-256 |
|---|---|---|
| `cluster-api.svg` | [Cluster API artwork from Kubernetes](https://kubernetes.io/images/blog/2020-04-21-Cluster-API-v1alpha3-Delivers-New-Features-and-an-Improved-User-Experience/kubernetes-cluster-logos_final-02.svg) | `065b47ee2083739ab467ba50ef7a262e5aacb994946a2c07eb0f332df29b43dd` |
| `argo.svg` | [Argo icon in CNCF artwork](https://github.com/cncf/artwork/blob/61532d8121546117e3383c3c1654a22c9eec49a7/projects/argo/icon/color/argo-icon-color.svg) | `e926e477a7912364ea2f582f9cb08b04c3adf92a7b67c39693095960ed50b46a` |
