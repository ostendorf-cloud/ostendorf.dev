# Tool icons

Each tile links to the project and shows its name beside a Simple Icons SVG. The site uses the
unchanged file as a mask in the text color. Simple Icons releases the collection under CC0.
The marks belong to their owners. CC0 grants no trademark rights. This list claims no permission
from any owner.

To remove an icon, delete its file in `public/logos`, the `icon` field in `shared/tools.ts` and
the row below. The link keeps its name.

To update the set, choose a version of [Simple Icons](https://www.npmjs.com/package/simple-icons),
check the owners' rules and verify the npm archive against its published SHA-512 integrity value.
Copy the files from `icons/` and update the version, integrity value, sources from
`data/simple-icons.json` and SHA-256 checksums below. Run `task check:site-test`.

Version `16.42.0` has integrity `sha512-GhPr3w9sJV0Wi8zf/AKqy3or4MD1JB5V1q3EppENndNs642JYj04eqGXTFDziFTGmcJUVNQ/ylszEjbjceFn5w==`.

| Tool | File | Simple Icons source | License or guidelines | Owner rules | SHA-256 |
|---|---|---|---|---|---|
| OpenStack | `openstack.svg` | https://www.openstack.org/brand/openstack-logo/ | https://www.openstack.org/brand/openstack-logo/ | https://openinfra.org/legal/trademark-policy/ | `084d1f3441a385845b587d78bb21f432724ab95382b56a82ef7240a3bf146a23` |
| Kubernetes | `kubernetes.svg` | https://github.com/kubernetes/kubernetes/tree/cac53883f4714452f3084a22e4be20d042a9df33/logo | None listed | https://www.linuxfoundation.org/legal/trademark-usage | `ceee2f4e87fa1533600672190c156194039f744fa9b5da10e83f002178e84b47` |
| Talos Linux | `talos.svg` | https://github.com/siderolabs/talos/blob/e3fda049fee62f3c5cef4ae08eaf848826a6dbed/website/assets/icons/logo.svg | None listed | https://www.siderolabs.com/ | `8a92856a1d610ff7fdf095dd6498ab4b6288123c546dd9d6eb5a04a0aedac933` |
| Cilium | `cilium.svg` | https://github.com/cilium/cilium/blob/774a91f0e7497d9c9085234005ec81f1065c3783/Documentation/images/logo-solo.svg | None listed | https://www.linuxfoundation.org/legal/trademark-usage | `884174c128a1b8b63a143f5316e231e56159d69dfa3910f376834216cfcc3869` |
| Ceph | `ceph.svg` | https://github.com/ceph/ceph/blob/b106a03dcddaee80493825e85bc5e399ab4d8746/src/pybind/mgr/dashboard/frontend/src/assets/Ceph_Logo.svg | None listed | https://ceph.io/assets/pdfs/ceph-trademark-policy-march-2026.pdf | `d86e5a80df62b084b473f06a5d5b10f87e96931c049c94862b02de7443a22f44` |
| Helm | `helm.svg` | https://helm.sh | None listed | https://www.linuxfoundation.org/legal/trademark-usage | `966f1f065a68819418daf146f4ef1acf20f96c3d33ea9ec8bb92ecdb553dac4e` |
| Flux | `flux.svg` | https://github.com/cncf/artwork/blob/c2e619cdf85e8bac090ceca7c0834c5cfedf9426/projects/flux/icon/black/flux-icon-black.svg | custom https://www.linuxfoundation.org/legal/trademark-usage https://www.cncf.io/brand-guidelines/ | https://www.linuxfoundation.org/legal/trademark-usage | `7a2f30a7c7638f48f62a6410051680ad64b0e9d9ce41b0fb5ccad4f8821d77dc` |
| Rancher | `rancher.svg` | https://rancher.com/brand-guidelines/ | https://rancher.com/brand-guidelines/ | https://www.rancher.com/brand-guidelines | `36fce41b3111d94ad87bbf3d8585d229a44ab72ac2e815b7a5e603dd2b9ec845` |
| Proxmox | `proxmox.svg` | https://www.proxmox.com/en/news/media-kit | https://www.proxmox.com/en/news/media-kit | https://www.proxmox.com/en/about/company-details/media-kit | `95b5f2bce5447030acfc03c326c396c6b768b5c95b64e53c17f8a6910e6b3df7` |
| VMware | `vmware.svg` | https://myvmware.workspaceair.com | None listed | https://www.broadcom.com/company/logo-request | `4c3970bf3955a3e95c7d9eef7f4f45528c487dffa92092ce9273913f8271029a` |
| OpenTofu | `opentofu.svg` | https://github.com/opentofu/brand-artifacts/blob/0d4d0d6050ca0ff06471400bc3249a64c145f659/symbol-only/transparent/SVG/on-light-mono.svg | None listed | https://github.com/opentofu/brand-artifacts/blob/main/LICENSE | `c706d33b7cbd4183105edac0f63a45932dce3b9b6aeaff53b90cd90d4f84bd92` |
| Ansible | `ansible.svg` | https://www.ansible.com/logos | None listed | https://www.redhat.com/en/about/trademark-guidelines-and-policies | `dde263ada8ced6d3ce092f9046fba6224eac3afae87274d912cef45210f8fff6` |
| GitLab | `gitlab.svg` | https://about.gitlab.com/press/press-kit/ | https://about.gitlab.com/handbook/marketing/corporate-marketing/brand-activation/trademark-guidelines/ | https://about.gitlab.com/handbook/marketing/brand-and-product-marketing/brand/brand-activation/trademark-guidelines/ | `c7c39058bd1b6f9f40334383bd5136bb8c5ba5e6a24200f2d1f18365e2526e28` |
| GitHub Actions | `githubactions.svg` | https://github.com/features/actions | None listed | https://brand.github.com/foundations/logo | `e8b23379b4d89e96731ae354ea9cd3d8ceddf67f411bde39853f215138843777` |
| Renovate | `renovate.svg` | https://github.com/user-attachments/assets/8533178e-b2c4-4e15-bb3d-8df9e19e3760 | https://docs.renovatebot.com/logo-brand-guidelines | https://docs.renovatebot.com/logo-brand-guidelines/ | `36f3b68578233fc3b9c78f8e0f26ba1902e120e2cd46c77ab5c395d92c739c45` |
| Prometheus | `prometheus.svg` | https://prometheus.io | None listed | https://www.linuxfoundation.org/legal/trademark-usage | `6dd2480e57936b879f7626b7c71dcd51163da700d8510843516a66316bf8f379` |
| Grafana | `grafana.svg` | https://grafana.com | None listed | https://grafana.com/trademark-policy/ | `e6da4ab998d25d509e27ce8a1f1afcb2d549907569b6fb1e4065890877cffefa` |
| OpenBao | `openbao.svg` | https://github.com/openbao/artwork/blob/8f75904040f9ca4fcba2b7a46581ecee536315b5/black/openbao-single-black.svg | CC-BY-SA-4.0 https://openbao.org/docs/policies/brand/ | https://lfprojects.org/policies/trademark-policy/ | `725e83076e3fbb461f90356ea50c721c80aa052a4185b34905340fadea09b2c8` |
| Keycloak | `keycloak.svg` | https://github.com/keycloak/keycloak-misc/blob/dee033f2d6d6b5c3a6ce8eb84e285f7e5626dbf6/logo/icon-black.svg | custom https://www.linuxfoundation.org/legal/trademark-usage | https://www.linuxfoundation.org/legal/trademark-usage | `19b76099675af10174406154a5c215f864ab6d30da39445ba8626ed0246470b1` |
| Harbor | `harbor.svg` | https://github.com/cncf/artwork/blob/ff2b2b5216e22f001ddd444ca580c484dd10302e/projects/harbor/icon/black/harbor-icon-black.svg | custom https://www.linuxfoundation.org/legal/trademark-usage https://github.com/cncf/artwork/blob/ff2b2b5216e22f001ddd444ca580c484dd10302e/README.md | https://www.linuxfoundation.org/legal/trademark-usage | `a671a26678a77b1d2015c918c4000bbf570dc8cc38be0425cd0320ceaab64112` |
| Go | `go.svg` | https://blog.golang.org/go-brand | https://blog.golang.org/go-brand | https://go.dev/brand | `36a745fe15584bf138d02ae6abcbdd155bc1cd4f4976634ad34861b2059db559` |
| TypeScript | `typescript.svg` | https://www.typescriptlang.org/branding | https://www.typescriptlang.org/branding | https://www.typescriptlang.org/branding/ | `7f023e8d1e767370306ec9437d2de5d5af97491d6208dd7799a3808a7c10a36a` |
| Vue.js | `vuedotjs.svg` | https://github.com/vuejs/art/blob/a1c78b74569b70a25300925b4eacfefcc143b8f6/logo.svg | CC-BY-NC-SA-4.0 https://github.com/vuejs/art/blob/a1c78b74569b70a25300925b4eacfefcc143b8f6/README.md | https://github.com/vuejs/art#readme | `2a57b59bd3ff2880f971f7f6cce2378d20bdfb1a54150a0a7ca9fd2fe1bfa781` |
| Nuxt | `nuxt.svg` | https://nuxt.com/design-kit | https://nuxt.com/design-kit | https://nuxt.com/design-kit | `7058584a5afd4eb2a71938f0401d02ab0f4b993919471c4f2ce588a9cc854e50` |
| Python | `python.svg` | https://www.python.org/community/logos/ | https://www.python.org/community/logos/ | https://www.python.org/psf/trademarks/ | `a90c00fd441482b4867ad5d7fa68db56aab4891f1b1e6879fe1ea3b355cf378f` |
| PostgreSQL | `postgresql.svg` | https://wiki.postgresql.org/wiki/Logo | https://www.postgresql.org/about/policies/trademarks/ | https://www.postgresql.org/about/policies/trademarks/ | `c8ccadbd88c9312c2ad3734c4861b31d3485ce179ee91d64793143f83cfa745c` |
| Docker | `docker.svg` | https://www.docker.com/company/newsroom/media-resources/ | https://www.docker.com/company/newsroom/media-resources/ | https://www.docker.com/legal/trademark-guidelines/ | `e91474e8e2ee0af54cb42104a0616625f678479a91c4a2bcbd2284352d78b57d` |
| Linux | `linux.svg` | https://www.linuxfoundation.org/the-linux-mark/ | None listed | https://kernel.org/doc/Documentation/images/COPYING-logo | `7e55f2779ae11a83c9dad2d0414a65d8ca7867d0716ce58bfe41ed299ae1447f` |
| Cloudflare | `cloudflare.svg` | https://www.cloudflare.com/logo/ | https://www.cloudflare.com/trademark/ | https://www.cloudflare.com/trademark/ | `408096d99907fd99e0863cb5d73f77a72537c6a85fd8d5e2704178a83a891f08` |
| Claude | `claude.svg` | https://claude.ai | None listed | https://www.anthropic.com/legal/trademark-guidelines | `2d6fda79eb18ddccca35b799eeb3cece0dfabc22520ce3b10abd25668df9fa93` |
