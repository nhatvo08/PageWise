# Third-Party Notices & Attributions

**Last Updated:** December 28, 2026  
**Vietnamese translation:** [docs/policies/THIRD_PARTY_NOTICES.vi.md](./docs/policies/THIRD_PARTY_NOTICES.vi.md) *(In case of any discrepancy, this English document is the canonical version.)*

---

## 1. License Scope Clarification

The **GNU Affero General Public License v3.0 (AGPL-3.0)** in [LICENSE](./LICENSE) applies to **PageWise's original source code** created by `nhatvo08`.

PageWise bundles or depends on third-party open-source software packages, fonts, and diagram shape/icon libraries. **Nothing in PageWise's `LICENSE` overrides or relicenses any third-party component.** Every third-party package, font, icon, and brand mark remains subject to its own upstream license, copyright, and trademark rights.

All company names, product names, logos, and vendor architecture icons included in diagram shape packs are the trademarks or registered trademarks of their respective owners. Inclusion in PageWise's Canvas diagram library is solely for user technical diagramming and does **not** imply affiliation with or endorsement by those owners.

---

## 2. Third-Party Shape & Icon Libraries (`libs/` & `assets/shape-packs/`)

PageWise's Canvas diagram editor includes 103 compiled shape packs (~41,256 shapes) built from source libraries in `libs/` and stored in `assets/shape-packs/`.

### 2.1 Packs with Explicit Upstream License Files in `libs/`

| Source Directory | Upstream Project / Copyright | License | Full License File in Repo |
| :--- | :--- | :--- | :--- |
| `libs/carbon/` | IBM Carbon Icons & Pictograms | Apache-2.0 | [libs/carbon/LICENSE](./libs/carbon/LICENSE) |
| `libs/flags/` | Circle Flags (HatScripts) | MIT | [libs/flags/LICENSE-circle-flags](./libs/flags/LICENSE-circle-flags) |
| `libs/flags/` | Flag Icons (Panayiotis Lipiridis) | MIT | [libs/flags/LICENSE-flag-icons](./libs/flags/LICENSE-flag-icons) |
| `libs/fluent/` | Microsoft Fluent UI System Icons | MIT | [libs/fluent/LICENSE](./libs/fluent/LICENSE) |
| `libs/fluent-emoji/` | Microsoft Fluent Emoji | MIT | [libs/fluent-emoji/LICENSE](./libs/fluent-emoji/LICENSE) |
| `libs/github/` | GitHub Octicons (GitHub, Inc.) | MIT | [libs/github/LICENSE](./libs/github/LICENSE) |
| `libs/gitlab/` | GitLab SVGs / Icons (GitLab Inc.) | MIT | [libs/gitlab/LICENSE](./libs/gitlab/LICENSE) |
| `libs/meteocons/` | Meteocons (Bas Milius) | MIT | [libs/meteocons/LICENSE](./libs/meteocons/LICENSE) |
| `libs/nps/` | National Park Service / Maki-style Symbols (Mapbox, LLC) | BSD | [libs/nps/LICENSE](./libs/nps/LICENSE) |
| `libs/oci/` | Oracle Cloud Infrastructure Architecture Icons | Apache-2.0 | [libs/oci/LICENSE](./libs/oci/LICENSE) |
| `libs/phosphor/` | Phosphor Icons | MIT | [libs/phosphor/LICENSE](./libs/phosphor/LICENSE) |
| `libs/tabler/` | Tabler Icons (Paweł Kuna) | MIT | [libs/tabler/LICENSE](./libs/tabler/LICENSE) |

### 2.2 Additional Open-Source & Vendor Diagram Packs in `libs/`

The following additional diagramming libraries (commonly sourced from open-source icon collections or vendor-provided architecture stencil kits) are included in `libs/` and compiled into `assets/shape-packs/`. Each remains governed by its respective upstream license and vendor brand guidelines:

- **Open-Source Icon Sets:** Font Awesome (`font-awesome.xml`), Material Design Icons & Material Symbols (`material-design-icons.xml`, `material-symbols.xml`), Heroicons (`hero-icons.xml`), Flat Color Icons (`flat-color-icons.xml`), GNOME Icons (`gnome-icons.xml`), Maki (`maki.xml`), Temaki (`temaki.xml`), Open Security Architecture (`osa-icons.xml`, `osa-icons-mono.xml`), Health Icons (`health/`), UN OCHA Humanitarian Icons (`un-ocha-icons*.xml`), Kubernetes Icons (`kubernetes.xml`), Chart / Delivery / Gesture / Voyage / Templates icon packs.
- **Vendor Architecture Stencils & Product Logos:** Arista (`arista/`, `arista.xml`), Commvault (`commvault/`), DigitalOcean (`digitalocean.xml`), Fortinet (`fortinet/`), Integration / Enterprise Integration patterns (`integration/`), Rubrik (`rubrik/`), TP-Link (`tp-link.xml`), Windows 10 Icons (`windows-10-icons.xml`).

> **Note for Forks & Redistributors:** If you redistribute or commercialize a fork of PageWise, you are responsible for verifying compliance with each upstream icon/stencil kit's license and trademark guidelines (or removing vendor packs you do not wish to redistribute).

---

## 3. Bundled Fonts

PageWise bundles variable web fonts via `@fontsource-variable/*` for offline reading and typography:
- **Inter** (`@fontsource-variable/inter`) — SIL Open Font License 1.1 (`OFL-1.1`)
- **JetBrains Mono** (`@fontsource-variable/jetbrains-mono`) — SIL Open Font License 1.1 (`OFL-1.1`)
- **Newsreader** (`@fontsource-variable/newsreader`) — SIL Open Font License 1.1 (`OFL-1.1`)

---

## 4. Major Open-Source Runtime Dependencies (`package.json`)

All direct runtime dependencies listed in [package.json](./package.json) are licensed under permissive or weak-copyleft open-source licenses compatible with AGPL-3.0 (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, OFL-1.1, and dual-licensed MPL-2.0/Apache-2.0 or MIT/GPL-3.0-or-later):

- **Framework & UI:** Next.js (MIT), React / React DOM (MIT), Tailwind CSS (MIT), Lucide Icons (`lucide-react`, ISC), `react-resizable-panels` (MIT).
- **Database & Local Search:** `better-sqlite3` (MIT), `sqlite-vec` (MIT OR Apache-2.0), Drizzle ORM (Apache-2.0).
- **AI SDK & Validation:** Vercel AI SDK (`ai`, `@ai-sdk/*`, Apache-2.0), Zod (MIT).
- **Document & Office Processing:** `pdfjs-dist` (Apache-2.0), `unpdf` (MIT), `@wisdomgarden/pptx-renderer` (MIT), `docx` (MIT), `exceljs` (MIT), `@e965/xlsx` (Apache-2.0), `mammoth` (BSD-2-Clause), `jszip` (MIT OR GPL-3.0-or-later), `@mozilla/readability` (Apache-2.0), `linkedom` (ISC), `playwright-core` (Apache-2.0).
- **Editors, Learning & Rendering:** TipTap (`@tiptap/*`, MIT), CodeMirror 6 (`@codemirror/*`, MIT), `ts-fsrs` (MIT), KaTeX (MIT), Mermaid (MIT), `react-markdown` / `remark-*` / `rehype-*` (MIT), `marked` (MIT), `highlight.js` (BSD-3-Clause).
- **Sanitization:** `dompurify` (MPL-2.0 OR Apache-2.0), `sanitize-html` (MIT).

Complete license texts for all installed npm packages are available in `node_modules/<package>/LICENSE` after running `npm install`.

---

## 5. Attribution Corrections & Removal Requests

We strive to respect every creator's copyright, license, and trademark rights. If you are a rights holder and believe that any icon pack, asset, or attribution in this repository:
- is missing a required license notice or credit, or
- should not be redistributed in this repository,

please contact us and we will **promptly update the attribution or remove the asset**:
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Contact Email:** `[your-contact-email@example.com]` *(replace with maintainer email before public launch)*
