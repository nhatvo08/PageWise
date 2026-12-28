# Thông báo & Ghi công Thành phần Bên thứ ba

**Cập nhật lần cuối:** 28/12/2026  
**Bản chuẩn tiếng Anh:** [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) *(Trong trường hợp có khác biệt, bản tiếng Anh tại thư mục gốc là bản chuẩn chính thức.)*

---

## 1. Làm rõ phạm vi giấy phép

Giấy phép **GNU Affero General Public License v3.0 (AGPL-3.0)** tại tệp [LICENSE](../../LICENSE) chỉ áp dụng cho **mã nguồn gốc của PageWise** do `nhatvo08` phát triển.

PageWise có sử dụng hoặc đóng gói kèm các thư viện mã nguồn mở, phông chữ và bộ hình khối/biểu tượng (shape/icon) vẽ sơ đồ của bên thứ ba. **Không có điều khoản nào trong tệp `LICENSE` của PageWise ghi đè hay tái cấp phép các thành phần bên thứ ba đó.** Mọi gói phần mềm, phông chữ, biểu tượng và nhãn hiệu bên thứ ba đều giữ nguyên giấy phép, bản quyền và quyền thương hiệu của chủ sở hữu gốc.

Mọi tên công ty, tên sản phẩm, logo và biểu tượng kiến trúc của các hãng có mặt trong thư viện sơ đồ Canvas đều là nhãn hiệu (trademark) của chủ sở hữu tương ứng. Việc tích hợp vào thư viện sơ đồ chỉ nhằm phục vụ người dùng vẽ sơ đồ kỹ thuật và **không** ngụ ý bất kỳ mối liên kết hay sự bảo chứng nào từ các hãng đó.

---

## 2. Thư viện Hình khối & Biểu tượng bên thứ ba (`libs/` & `assets/shape-packs/`)

Trình vẽ sơ đồ Canvas của PageWise tích hợp 103 gói hình khối đã biên dịch (~41.256 hình khối) từ thư mục nguồn `libs/` và lưu tại `assets/shape-packs/`.

### 2.1 Các gói có tệp `LICENSE` gốc ngay trong thư mục `libs/`

| Thư mục nguồn | Dự án / Chủ sở hữu gốc | Giấy phép | Tệp giấy phép trong repo |
| :--- | :--- | :--- | :--- |
| `libs/carbon/` | IBM Carbon Icons & Pictograms | Apache-2.0 | [libs/carbon/LICENSE](../../libs/carbon/LICENSE) |
| `libs/flags/` | Circle Flags (HatScripts) | MIT | [libs/flags/LICENSE-circle-flags](../../libs/flags/LICENSE-circle-flags) |
| `libs/flags/` | Flag Icons (Panayiotis Lipiridis) | MIT | [libs/flags/LICENSE-flag-icons](../../libs/flags/LICENSE-flag-icons) |
| `libs/fluent/` | Microsoft Fluent UI System Icons | MIT | [libs/fluent/LICENSE](../../libs/fluent/LICENSE) |
| `libs/fluent-emoji/` | Microsoft Fluent Emoji | MIT | [libs/fluent-emoji/LICENSE](../../libs/fluent-emoji/LICENSE) |
| `libs/github/` | GitHub Octicons (GitHub, Inc.) | MIT | [libs/github/LICENSE](../../libs/github/LICENSE) |
| `libs/gitlab/` | GitLab SVGs / Icons (GitLab Inc.) | MIT | [libs/gitlab/LICENSE](../../libs/gitlab/LICENSE) |
| `libs/meteocons/` | Meteocons (Bas Milius) | MIT | [libs/meteocons/LICENSE](../../libs/meteocons/LICENSE) |
| `libs/nps/` | National Park Service / Maki Symbols (Mapbox, LLC) | BSD | [libs/nps/LICENSE](../../libs/nps/LICENSE) |
| `libs/oci/` | Oracle Cloud Infrastructure Architecture Icons | Apache-2.0 | [libs/oci/LICENSE](../../libs/oci/LICENSE) |
| `libs/phosphor/` | Phosphor Icons | MIT | [libs/phosphor/LICENSE](../../libs/phosphor/LICENSE) |
| `libs/tabler/` | Tabler Icons (Paweł Kuna) | MIT | [libs/tabler/LICENSE](../../libs/tabler/LICENSE) |

### 2.2 Các bộ biểu tượng nguồn mở & bộ stencil kiến trúc khác trong `libs/`

Các bộ biểu tượng bổ sung dưới đây (từ các dự án icon mã nguồn mở hoặc bộ stencil kiến trúc do các hãng cung cấp) được lưu trong `libs/` và biên dịch vào `assets/shape-packs/`, mỗi bộ vẫn tuân theo giấy phép và hướng dẫn thương hiệu của chủ sở hữu gốc:

- **Bộ biểu tượng nguồn mở:** Font Awesome (`font-awesome.xml`), Material Design Icons & Material Symbols (`material-design-icons.xml`, `material-symbols.xml`), Heroicons (`hero-icons.xml`), Flat Color Icons (`flat-color-icons.xml`), GNOME Icons (`gnome-icons.xml`), Maki (`maki.xml`), Temaki (`temaki.xml`), Open Security Architecture (`osa-icons.xml`, `osa-icons-mono.xml`), Health Icons (`health/`), UN OCHA Humanitarian Icons (`un-ocha-icons*.xml`), Kubernetes Icons (`kubernetes.xml`), cùng các bộ Chart / Delivery / Gesture / Voyage / Templates.
- **Bộ biểu tượng kiến trúc & sản phẩm của hãng:** Arista (`arista/`, `arista.xml`), Commvault (`commvault/`), DigitalOcean (`digitalocean.xml`), Fortinet (`fortinet/`), Integration (`integration/`), Rubrik (`rubrik/`), TP-Link (`tp-link.xml`), Windows 10 Icons (`windows-10-icons.xml`).

> **Lưu ý cho bản Fork & Phân phối lại:** Nếu bạn phân phối lại hoặc thương mại hóa bản fork của PageWise, bạn tự chịu trách nhiệm kiểm tra mức độ tuân thủ giấy phép và quy định nhãn hiệu của từng bộ icon/stencil gốc (hoặc gỡ bỏ các gói bạn không muốn phân phối kèm).

---

## 3. Phông chữ tích hợp sẵn

PageWise đóng gói phông chữ biến thiên qua `@fontsource-variable/*` để đọc tài liệu ngoại tuyến:
- **Inter** (`@fontsource-variable/inter`) — SIL Open Font License 1.1 (`OFL-1.1`)
- **JetBrains Mono** (`@fontsource-variable/jetbrains-mono`) — SIL Open Font License 1.1 (`OFL-1.1`)
- **Newsreader** (`@fontsource-variable/newsreader`) — SIL Open Font License 1.1 (`OFL-1.1`)

---

## 4. Thư viện mã nguồn mở chính (`package.json`)

Toàn bộ thư viện runtime trong [package.json](../../package.json) đều sử dụng giấy phép mã nguồn mở tương thích với AGPL-3.0 (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, OFL-1.1 và giấy phép kép MPL-2.0/Apache-2.0 hoặc MIT/GPL-3.0-or-later):

- **Khung ứng dụng & Giao diện:** Next.js (MIT), React / React DOM (MIT), Tailwind CSS (MIT), Lucide Icons (`lucide-react`, ISC), `react-resizable-panels` (MIT).
- **Cơ sở dữ liệu & Tìm kiếm cục bộ:** `better-sqlite3` (MIT), `sqlite-vec` (MIT OR Apache-2.0), Drizzle ORM (Apache-2.0).
- **AI SDK & Kiểm tra dữ liệu:** Vercel AI SDK (`ai`, `@ai-sdk/*`, Apache-2.0), Zod (MIT).
- **Xử lý tài liệu & tệp Office:** `pdfjs-dist` (Apache-2.0), `unpdf` (MIT), `@wisdomgarden/pptx-renderer` (MIT), `docx` (MIT), `exceljs` (MIT), `@e965/xlsx` (Apache-2.0), `mammoth` (BSD-2-Clause), `jszip` (MIT OR GPL-3.0-or-later), `@mozilla/readability` (Apache-2.0), `linkedom` (ISC), `playwright-core` (Apache-2.0).
- **Soạn thảo, Học tập & Hiển thị:** TipTap (`@tiptap/*`, MIT), CodeMirror 6 (`@codemirror/*`, MIT), `ts-fsrs` (MIT), KaTeX (MIT), Mermaid (MIT), `react-markdown` / `remark-*` / `rehype-*` (MIT), `marked` (MIT), `highlight.js` (BSD-3-Clause).
- **Làm sạch HTML/XSS:** `dompurify` (MPL-2.0 OR Apache-2.0), `sanitize-html` (MIT).

Toàn văn giấy phép của từng gói npm được cài nằm tại `node_modules/<tên-gói>/LICENSE` sau khi chạy `npm install`.

---

## 5. Yêu cầu bổ sung ghi công hoặc gỡ bỏ tài sản

Chúng tôi luôn tôn trọng bản quyền, giấy phép và nhãn hiệu của mọi tác giả. Nếu bạn là chủ sở hữu quyền đối với bất kỳ bộ icon, tài sản hay thành phần nào trong kho mã nguồn này và nhận thấy:
- còn thiếu thông tin ghi công hoặc giấy phép yêu cầu, hoặc
- không muốn tài sản đó được phân phối kèm trong kho mã nguồn,

vui lòng liên hệ để chúng tôi **cập nhật ghi công hoặc gỡ bỏ nhanh chóng**:
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Email liên hệ:** `[your-contact-email@example.com]` *(thay bằng email của tác giả trước khi công khai)*
