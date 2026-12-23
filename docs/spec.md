# Đặc Tả Hệ Thống PageWise (`docs/spec.md`)

> **Trạng thái tài liệu**: Đặc tả toàn diện chuẩn **Single Source of Truth (As-Is Verified)**, kiểm chứng trực tiếp 100% từ mã nguồn PageWise v`0.1.0`.  
> **Đối tượng đọc**: Product Manager, Kỹ sư phần mềm, Reviewer kiến trúc và AI Coding Agents.  
> **Phạm vi**: Mô tả đầy đủ từ tầm nhìn sản phẩm, kiến trúc hệ thống, 18 feature slices, giao diện & i18n, 41 bảng cơ sở dữ liệu + 3 bảng ảo, 133 API endpoints, các engine lõi (Ingestion, Hybrid RAG, Multi-Provider AI, Agentic Chat, Extension Studio, FSRS/Mastery, Artifact Studio, Shape Library), bảo mật đến vận hành & kiểm thử. Phần **Giới hạn hiện tại & định hướng mở rộng** được tách riêng tại [Phần 10](#10-giới-hạn-hiện-tại--định-hướng-mở-rộng-tách-biệt-với-as-is).

---

## Mục Lục Nhanh

1. [Tổng Quan Sản Phẩm & Tầm Nhìn](#1-tổng-quan-sản-phẩm--tầm-nhìn)
2. [Kiến Trúc Hệ Thống & Công Nghệ](#2-kiến-trúc-hệ-thống--công-nghệ)
3. [Đặc Tả Giao Diện, App Router, Viewers & Trạng Thái Client](#3-đặc-tả-giao-diện-app-router-viewers--trạng-thái-client)
4. [Đặc Tả Chi Tiết 18 Feature Slices](#4-đặc-tả-chi-tiết-18-feature-slices)
5. [Đặc Tả Cơ Sở Dữ Liệu (SQLite + Drizzle + FTS5 + sqlite-vec)](#5-đặc-tả-cơ-sở-dữ-liệu-sqlite--drizzle--fts5--sqlite-vec)
6. [Đặc Tả API Reference Đầy Đủ (133 Endpoints)](#6-đặc-tả-api-reference-đầy-đủ-133-endpoints)
7. [Các Engine Cốt Lõi & Thuật Toán](#7-các-engine-cốt-lõi--thuật-toán)
8. [Bảo Mật, Quyền Riêng Tư & Phòng Thủ Chiều Sâu](#8-bảo-mật-quyền-riêng-tư--phòng-thủ-chiều-sâu)
9. [Vận Hành, Đóng Gói, Biến Môi Trường & Kiểm Thử](#9-vận-hành-đóng-gói-biến-môi-trường--kiểm-thử)
10. [Giới Hạn Hiện Tại & Định Hướng Mở Rộng (Tách Biệt Với As-Is)](#10-giới-hạn-hiện-tại--định-hướng-mở-rộng-tách-biệt-với-as-is)

### Bảng Tham Chiếu Chéo Tài Liệu Chuyên Sâu Trong `docs/`

`docs/spec.md` được viết để đọc độc lập từ A–Z. Khi cần xem thêm hướng dẫn sử dụng chi tiết hoặc checklist theo chuyên đề, tham chiếu các tài liệu sẵn có:

| Tài liệu | Nội dung chính |
|---|---|
| [AGENTS.md](../AGENTS.md) | Quy ước cộng tác cho AI Agent & Developer, ranh giới feature, checklist kiểm chứng. |
| [docs/ARCHITECTURE.md](./ARCHITECTURE.md) | Bản đồ mở rộng Plugin Sockets (`src/core/`), hướng dẫn scaffold feature/tool/ai-task và đăng ký Settings. |
| [docs/artifact-studio.vi.md](./artifact-studio.vi.md) | Hướng dẫn chuyên sâu về Artifact Studio (DOCX/XLSX/PPTX/Web/Chart/SVG/Whiteboard) trong AI Chat. |
| [docs/notes-canvas.vi.md](./notes-canvas.vi.md) | Hướng dẫn chuyên sâu về hệ thống Ghi chú Obsidian Vault & Infinite JSON Canvas / draw.io Studio. |
| [docs/CHAT_EXTENSIONS.md](./CHAT_EXTENSIONS.md) | Đặc tả Extension Studio v2 (Custom Tools, Commands/Workflows, Skills, Hooks, Secrets, Local Sync). |
| [docs/chat-plugins.vi.md](./chat-plugins.vi.md) | Hướng dẫn tạo plugin JSON cho Chat AI và chạy registry theo phạm vi workspace. |
| [docs/pagewise-learning-ux-review.vi.md](./pagewise-learning-ux-review.vi.md) | Rà soát trải nghiệm và chất lượng sư phạm học tập của PageWise. |
| [docs/phase4-ui-checklist.md](./phase4-ui-checklist.md) | Checklist kiểm thử thủ công UI/runtime cho đợt tái cấu trúc Phase 4. |

---

## 1. Tổng Quan Sản Phẩm & Tầm Nhìn

### 1.1 PageWise là gì?

**PageWise** là một không gian làm việc **đọc sâu (deep reading)**, **học tập chủ động (active learning)**, **quản lý tri thức cá nhân (PKM)** và **trợ lý AI đa tác nhân (agentic AI workspace)** chạy **cục bộ trên máy người dùng (local-first)**. Hệ thống được xây dựng trên nền Next.js 15 (App Router), React 19, SQLite tích hợp tìm kiếm toàn văn FTS5 + tìm kiếm vector `sqlite-vec`, Drizzle ORM, Vercel AI SDK v7 và thuật toán lặp lại ngắt quãng FSRS-6 (`ts-fsrs`).

### 1.2 Triết Lý Thiết Kế Cốt Lõi

1. **Local-First & Zero-Setup**: Toàn bộ dữ liệu (tài liệu gốc, chunk, embedding, ghi chú, canvas, flashcard, lịch sử chat, khóa API đã mã hóa) nằm gọn trong một thư mục `PAGEWISE_DATA_DIR` (mặc định `./data`). Không cần tài khoản đăng ký, không cần PostgreSQL/Redis ngoài, không bắt buộc API key AI để đọc tài liệu và ghi chú.
2. **Privacy-First & Defense-in-Depth**: Mặc định chỉ bind `127.0.0.1`; chặn truy cập mạng khi chưa cấu hình HTTP Basic Auth; mã hóa mọi API key và secret bằng AES-256-GCM; phòng thủ SSRF có DNS pinning, ZIP bomb guard, path traversal guard và sandbox thực thi mã/trình duyệt.
3. **Closed-Loop Active Learning**: Biến đọc thụ động thành chu trình khép kín: **Nạp tài liệu → Đọc & Highlight → Hỏi đáp RAG có trích dẫn → Ghi chú/Feynman Check → Flashcard FSRS & Quiz theo thang Bloom → Chấm điểm Mastery từng đơn vị kiến thức (Unit) → Lộ trình ôn tập thích ứng (Study Coach)**.
4. **BYOM (Bring Your Own Model) & Task-Level Routing**: Hỗ trợ 4 nhóm provider (`openai`, `google`, `anthropic`, `openai-compatible` kể cả Ollama/vLLM/OpenRouter/relay) với định tuyến tinh vi đến từng **29 tác vụ AI** phân tầng từ Toàn cục → Môn học → Tài liệu → Phiên chat.
5. **Extensible Core (Plugin-Socket Architecture)**: Tách biệt rạch ròi 18 vertical feature slices quanh 25 plugin registries thuần client-safe trong `src/core/`, kết hợp Extension Studio cho phép người dùng hoặc chính AI tự tạo Custom Tools, Workflows, Skills, Hooks và MCP Servers ngay trong ứng dụng.

### 1.3 Bản Đồ Năng Lực Toàn Diện (Core Capabilities Matrix)

| Trụ cột | Năng lực cốt lõi | Route / Bề mặt chính |
|---|---|---|
| **1. Document Ingestion & Multi-Format Reader** | Nạp 14 định dạng (PDF, MD, TXT, DOCX, EPUB, HTML/Web URL có render JS Playwright, YouTube & Audio/Video có transcript/Gemini speech, PPTX Original Shadow DOM + Text, XLSX/CSV, Code/Jupyter `.ipynb`, Image, ZIP/File); Browser Web Clipper; TOC 2 tầng (thuật toán + AI) & chỉnh sửa thủ công; Vision OCR & Region Snip. | `/library`, `/reader/[id]`, `extensions/pagewise-clipper/` |
| **2. Split-Pane Active Study Studio** | 6 tab studio cạnh trình đọc: **AI Chat Tutor** (4 chế độ Standard/Socratic/Intuitive/Exam, trích dẫn click nhảy đúng đoạn), **Notes & Highlights**, **FSRS Flashcards** (Q&A, Cloze, Image Occlusion), **Bloom Quizzes** (MCQ & Tự luận chấm AI), **Summaries & Mindmaps** (4 định dạng + Active Recall Occlusion), **Study Coach** (Mastery Map & Adaptive Plan). | `/reader/[id]`, `/flashcards`, `/flashcards/review`, `/` |
| **3. Obsidian-Style Vault & Infinite Canvas** | Trình soạn thảo Markdown **CodeMirror 6** (Live Preview, KaTeX, Mermaid, `[[wikilinks]]`, `![[embeds]]`, block-ID, backlinks, Daily Notes, YAML properties, Force Graph); **Infinite JSON Canvas + draw.io Studio** (đa trang, layer, 103 bộ shape packs với 41.256 hình khối, Mermaid/draw.io import-export, Canvas AI); Import/Export Vault ZIP & đồng bộ thư mục cục bộ. | `/notes` |
| **4. NotebookLM-Style Course Notebooks** | Workspace 3 cột (Sources – Chat/Document Stage – Course Studio) kết hợp đa tài liệu: RAG xuyên tài liệu, Deep Research streaming, Web Discovery, 15 loại Studio Artifact (Study Guide, Briefing, FAQ, Comparison, Mindmap, Slide Deck, Slide Overview, Data Table, Infographic, Timeline, Interactive Report, Knowledge Graph, Study Plan, Note, **Audio Overview 2 MC** có TTS lai + hỏi đáp cắt ngang "Ask Hosts"), Đề thi thử bền vững. | `/courses`, `/courses/[id]` |
| **5. Agentic Standalone Chat & Extension Studio** | Trò chuyện AI toàn workspace (`/chat` & Quick Drawer `Alt+C`) với Projects, Assistants, `@mention` tài liệu/ghi chú/môn học, Compare Mode song song nhiều model, Voice I/O, Workspace Files & JS Sandbox, MCP Client (HTTP/SSE/stdio), Skills, Lifecycle Hooks, Extension Studio v2 (7 loại Custom Tool + Workflow Engine + Encrypted Secrets) và cơ chế Human-in-the-Loop Approval Cards. | `/chat`, Quick Chat Drawer |
| **6. Artifact Studio (Office, Web & Visuals)** | Khung tạo, chỉnh sửa trực tiếp, quản lý phiên bản SQLite và xuất nhị phân cho **22 loại Artifact**: Word DOCX (trình soạn thảo **TipTap**), Excel XLSX/CSV (26 hàm công thức sống), PowerPoint PPTX (Slide Scene Editor + Presentation Mode), Web/React Sandbox iframe có CSP + Console, SVG Design Studio, 9 loại Chart, Whiteboard, Flashcards, LaTeX, ICS Calendar, CodeMirror Diff. | Split-Pane / Drawer trong `/chat` & `/reader/[id]` |

### 1.4 Chu Trình Học Tập Khép Kín (End-to-End Learning Loop)

```mermaid
flowchart LR
    Ingest["1. Nap tai lieu\n(PDF, Web, YouTube, PPTX, DOCX, Code...)"] --> Index["2. Tach Unit + TOC\nFTS5 + Embedding + sqlite-vec"]
    Index --> Read["3. Doc sau Split-Pane\nHighlight, Bookmark, Vision Snip/OCR"]
    Read --> Chat["4. AI Chat Tutor\nHybrid RAG + Citations + Tools"]
    Read --> Notes["5. Vault & Canvas\nWikilinks, Feynman Check, Diagram"]
    Chat --> Artifacts["6. Artifact & Course Studio\nStudy Guide, Audio Overview, Slides, Office"]
    Notes --> Practice["7. Luyen tap chu dong\nFSRS Flashcards + Bloom Quiz"]
    Read --> Practice
    Practice --> Mastery["8. Tinh diem Mastery theo Unit\nQuiz (0.45) + Feynman (0.35) + FSRS (0.25)"]
    Mastery --> Coach["9. Study Coach & Dashboard\nPhat hien diem yeu + Lo trinh hang ngay"]
    Coach --> Read
```

---

## 2. Kiến Trúc Hệ Thống & Công Nghệ

### 2.1 Tech Stack Đầy Đủ

| Tầng | Công nghệ & Phiên bản chính (từ `package.json`) | Vai trò |
|---|---|---|
| **Runtime** | Node.js `>=24.0.0` (tự cấp Portable Node 24 LTS qua launcher), TypeScript `^5` (`strict: true`) | Máy chủ cục bộ, native addons (`better-sqlite3`, `sqlite-vec`). |
| **Web Framework** | Next.js `15.5.31` (App Router, `next start`), React `19.1.0`, Tailwind CSS `^4` (`@tailwindcss/postcss`) | SSR/CSR, API Route Handlers, Middleware bảo mật, giao diện responsive + PWA. |
| **Database & Search** | `better-sqlite3` `^13.2.0`, `drizzle-orm` `^0.45.4`, `drizzle-kit` `^0.31.11`, SQLite FTS5, `sqlite-vec` `^0.1.9` | Lưu trữ quan hệ (41 bảng), tìm kiếm toàn văn không dấu tiếng Việt, tìm kiếm vector cosine. |
| **AI & Agents** | Vercel AI SDK `ai` `^7.1.5`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`, `zod` `^4.6.7` | Đa nhà cung cấp LLM/Embedding/Vision, streaming, structured output, tool calling, MCP. |
| **Document Parsing & Rendering** | `unpdf`, `pdfjs-dist`, `mammoth`, `docx`, `exceljs`, `@e965/xlsx`, `@wisdomgarden/pptx-renderer`, `jszip`, `fast-xml-parser`, `linkedom`, `@mozilla/readability`, `playwright-core`, `image-size` | Phân tích 14 định dạng đầu vào, xuất nhị phân Office/Anki/ZIP, render JS trang web & YouTube. |
| **Editors, Math & Visuals** | CodeMirror 6 (`@codemirror/*`), TipTap 3 (`@tiptap/*`), `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, `mermaid`, `highlight.js`, `react-resizable-panels`, `lucide-react` | Trình soạn thảo Vault Markdown, trình soạn thảo DOCX, công thức toán, sơ đồ, chia khung. |
| **Learning & Security** | `ts-fsrs` `^6.0.1`, `sanitize-html`, Node `crypto` (AES-256-GCM), Node `vm` | Lập lịch ôn tập FSRS-6, làm sạch HTML/SVG, mã hóa khóa bí mật, sandbox JS. |
| **Fonts** | `@fontsource-variable/inter`, `@fontsource-variable/newsreader`, `@fontsource-variable/jetbrains-mono` | Phông chữ tự host offline hoàn toàn (Sans, Serif, Mono). |
| **Testing & Tooling** | Vitest `^5.1.2`, ESLint `^9` (`eslint-config-next`), `tsx`, `esbuild` | 134 bộ unit/integration tests, architecture contract tests, smoke scripts E2E. |

### 2.2 Sơ Đồ Kiến Trúc Tổng Thể

```mermaid
flowchart TB
    subgraph Client["Trinh duyet / PWA / Web Clipper Extension"]
        UI["Next.js App Router UI\n(10 Pages, AppShell, SplitPaneWorkspace)"]
        Viewers["Document Viewers\n(PDF.js, PPTX Shadow DOM, Video, Markdown, Code, Sheet)"]
        Editors["Editors & Studios\n(CodeMirror 6 Vault, JSON Canvas, Artifact TipTap/Sheet/Slide)"]
        Clipper["Browser Web Clipper\n(Manifest V3 Extension)"]
    end

    subgraph Edge["Tang Bao Ve & Routing (Next.js 15)"]
        MW["src/middleware.ts\nLoopback Guard, Basic Auth, CSRF/Origin, 64MB Cap, Clipper CORS"]
        API["133 API Route Handlers (src/app/api/**)\nThin Zod Parse + withApiHandler + no-store"]
    end

    subgraph Core["Tang Nghiep Vu Feature-First & Plugin Sockets"]
        CoreSockets["src/core/ (Client-Safe Pure Layer)\n25 Map Registries + Contracts"]
        Features["18 Feature Slices (src/features/*)\nDual Barrel: index.ts (Client) | server.ts (Server)"]
        LibEngines["src/lib/ Engines\nAdapters (14) | AI/RAG | Learning (FSRS/Mastery/Anki) | Security | Shape Library"]
    end

    subgraph Persistence["Luu Tru Cuc Bo (PAGEWISE_DATA_DIR)"]
        SQLite["SQLite pagewise.db (WAL)\n41 Tables + 2 FTS5 + vec_document_chunks"]
        FS["Local Filesystem\nuploads/ | note-assets/ | course-audio/ | plugins/ | .secret"]
        Packs["assets/shape-packs/\n103 gzipped packs (41,256 shapes)"]
    end

    subgraph External["Dich Vu Ngoai (Tuy chon / On-Demand)"]
        LLMs["AI Providers\nOpenAI | Google Gemini | Anthropic | Ollama / Compatible"]
        MCP["MCP Servers\nHTTP / SSE / Local stdio"]
        Headless["Sandboxed Playwright Chromium/Edge\n(URL JS Render & YouTube Transcript)"]
    end

    UI --> MW
    Viewers --> MW
    Editors --> MW
    Clipper --> MW
    MW --> API
    API --> Features
    Features --> CoreSockets
    Features --> LibEngines
    Features --> SQLite
    Features --> FS
    LibEngines --> SQLite
    LibEngines --> FS
    Editors --> Packs
    LibEngines --> LLMs
    Features --> MCP
    LibEngines --> Headless
```

### 2.3 Cấu Trúc Thư Mục Feature-First & Quy Tắc Biên Kiến Trúc

```text
pagewise/
├── assets/shape-packs/     # 103 bộ stencil nén .pack.json.gz + catalog.json (41,256 shapes)
├── data/                   # Thư mục dữ liệu mặc định (PAGEWISE_DATA_DIR): pagewise.db, .secret, uploads/...
├── docs/                   # Đặc tả & tài liệu chuyên sâu (spec.md, ARCHITECTURE.md, ...)
├── drizzle/                # 27 bản SQL migration (0000_baseline.sql -> 0026_greedy_taskmaster.sql)
├── extensions/             # PageWise Browser Web Clipper (Manifest V3)
├── libs/                   # 103 file nguồn draw.io .xml + 45 Arista .svg gốc
├── public/                 # Static assets & pdf.worker.min.mjs (đồng bộ tự động từ pdfjs-dist)
├── scripts/                # Smart launcher, doctor, scaffold CLI, shape CLI, smoke tests
├── src/
│   ├── core/               # 11 module, 25 plugin registries thuần client-safe (CẤM DB/fs/features/lib)
│   ├── contracts/          # Kiểu dữ liệu chia sẻ giữa các domain (document, learning, canvas, card-limits)
│   ├── shared/             # withApiHandler, ApiError, apiFetch, reader-prefs, useStudyTime
│   ├── db/                 # Singleton SQLite + Drizzle migrator + sqlite-vec + 6 file schema
│   ├── app/                # 10 pages, layouts, error boundaries, manifest + 133 API route handlers
│   ├── components/         # layout/, providers/, shared/ (RichMarkdown), studio/, ui/, viewer/
│   ├── features/           # 18 vertical slices (mỗi slice có dual barrel index.ts & server.ts)
│   ├── lib/                # adapters/, ai/, i18n/, learning/, security/, shape-library/, crypto.ts
│   └── middleware.ts       # Bảo vệ truy cập mạng, Basic Auth, CSRF/Origin, body cap, Clipper token
└── tests/                  # 134 bộ Vitest (*.test.ts) + evals/rag-eval.ts + extension-fixture.ts
```

**Các hàng rào bảo vệ kiến trúc tự động (ESLint + Contract Tests)**:
- **Cấm import sâu vào feature**: `eslint.config.mjs` chặn ở mức `error` mọi import kiểu `@/features/*/{components,hooks,service,prompts,schemas,api,types}/*` từ bên ngoài feature. Bắt buộc đi qua dual barrel:
  - `@/features/<name>` (`index.ts`): chỉ export code client-safe; ESLint cấm `@/db`, `fs`, `path`, `better-sqlite3`, `@/features/*/server`.
  - `@/features/<name>/server` (`server.ts`): chỉ dùng ở API route, Server Component và backend tests.
- **`src/core/` thuần khiết tuyệt đối**: ESLint cấm `@/db`, `fs`, `path`, `better-sqlite3`, `@/features/*`, `@/lib/*`.
- **Kiểm soát kích thước file**: Mục tiêu 250–400 dòng; ESLint cảnh báo `max-lines` tại **450 dòng** (không tính dòng trống & comment).
- **`tests/architecture-contracts.test.ts`**: Tự động kiểm chứng tính thuần client-safe của `src/core/`, không rò rỉ server-only trong mọi `features/*/index.ts`, và hành vi các socket helpers.

### 2.4 Kiến Trúc 25 Plugin Sockets Trong `src/core/`

Mọi registry được khởi tạo từ `createRegistry<T>(name, { allowOverride })` trong `src/core/registry.ts` (hỗ trợ `register`, `registerMany`, `unregister`, `get`, `require`, `has`, `list`, `filter`, `clear`, `size` và trả về hàm `dispose()`).

| # | Module (`src/core/`) | Registries | `allowOverride` | Built-in Registrations / Ghi chú |
|---|---|---|---|---|
| 1 | `ai-tools/index.ts` | `aiToolRegistry`, `actionApprovalRegistry` | `false` | 6 tool plugins (`chat.document-tools`, `chat.note-tools`, `chat.study-tools`, `chat.artifacts`, `chat.workspace-bridge-tools`, `chat-extensions.meta-tools`); 3 approval plugins (`note_action`, `workspace_action`, `extension_action`). |
| 2 | `chat-engine/index.ts` | `chatEngineRegistry`, `toolCallRecoveryRegistry` | `false` | `chat.dsml-recovery` (priority 10), `chat.xml-fenced-recovery` (priority 20); `chatEngineRegistry` sẵn sàng cho engine adapter mới. |
| 3 | `chat-extensions/index.ts` | `slashCommandRegistry`, `mentionProviderRegistry`, `contextProviderRegistry` | `false` | 15 reader/standalone slash commands (`src/features/chat/slash-commands.ts`), 8 course slash commands + `course.sources` mention provider (`src/features/courses/course-commands.ts`). |
| 4 | `chat-hooks/index.ts` | `chatHookRegistry` | `false` | Socket lập trình cho 4 sự kiện (`before_send`, `before_tool_call`, `after_tool_call`, `after_response`), gộp chạy cùng DB `chat_hooks`. |
| 5 | `documents/index.ts` | `documentFormatRegistry`, `documentAdapterRegistry`, `documentViewerRegistry` | `false` | 14 format descriptors & adapters (`pdf`, `md`, `txt`, `docx`, `epub`, `html`, `pptx`, `xlsx`, `csv`, `image`, `audio`, `video`, `code`, `file`); viewers (`xlsx`, `image`, `audio`, `code`, `file`, `youtube-study`, và 5 artifact viewers). |
| 6 | `studio/index.ts` | `studioGeneratorRegistry` | `false` | 7 generators trong `courses/register-plugins.ts` (`course.artifact`, `course.slide_deck`, `course.slide_overview`, `course.infographic`, `course.interactive_report`, `course.timeline`, `course.data_table`). |
| 7 | `ai-pipeline/index.ts` | `providerHookRegistry`, `retrievalStrategyRegistry`, `rerankerRegistry`, `embeddingHookRegistry` | `false` | `retrieval.fts`, `retrieval.vector`, `retrieval.hybrid`, `rerank.default` (`src/lib/ai/retrieval/register-plugins.ts`); `providerHookRegistry` & `embeddingHookRegistry` là open sockets. |
| 8 | `settings/index.ts` | `settingsRegistry`, `settingsSectionRegistry` | `true` | 8 danh mục `SETTINGS_CATEGORIES`, đăng ký tự động toàn bộ định nghĩa & section trong `src/features/settings/registry.ts`; cung cấp `resolveLayeredValue` & tìm kiếm mờ (fuzzy search). |
| 9 | `shapes/index.ts` | `shapeCategoryRegistry`, `shapeRegistry`, `shapePackRegistry` | `true` | Nạp builtin shapes (`legacy-shapes-adapter.ts`) + đồng bộ runtime custom & compiled shape packs (`registerShapePack`). |
| 10 | `agent-harness/index.ts` | `toolRiskRegistry`, `harnessMiddlewareRegistry` | `false` | 3 mức rủi ro (`safe`, `review`, `dangerous`) với fallback regex (`resolveToolRiskLevel`, `evaluateToolPermission`) và middleware hooks (`beforeStep`, `beforeTool`, `afterTool`, `onStepFinish`). |
| 11 | `ai-tasks/index.ts` | `aiTaskGroupRegistry`, `aiTaskRegistry` | `true` | 7 nhóm tác vụ (`chat`, `reader`, `study`, `courses`, `notes`, `media`, `rag`) và **29 tác vụ AI** định nghĩa bằng `defineAiTask()` + hợp nhất nhiều tầng `mergeTaskOverrideLayers()`. |

### 2.5 Contracts Dùng Chung & Hạ Tầng API (`src/contracts/`, `src/shared/`)

- **`src/contracts/`**:
  - `document.ts`: `DocumentDetail`, `DocumentOcrStatus`, `NormalizedRect`, `HighlightLocator`, `TextSelectionInfo`, `NavigationRequest`.
  - `learning.ts`: `HighlightItem`, `BookmarkItem`, `NoteItem`, `NoteFolderItem`, `NoteLinkItem`, `VaultGraphData`, `TutorMode`, `SummaryFormat`, `BloomLevel`, `FlashcardType`, `ImageOcclusionData`, `StudioTab`.
  - `canvas.ts`: Chuẩn JSON Canvas 1.0 mở rộng PageWise/draw.io (`JsonCanvasData`, `JsonCanvasNode`, `JsonCanvasEdge`, `CanvasPage`, `CanvasLayer`, `CanvasTableData`, `CanvasCustomStencil`, `CanvasDiagramSettings`, `CanvasShapeParams`).
  - `card-limits.ts`: `CardLimits` theo dõi hạn mức thẻ mới/ôn tập trong ngày.
- **`src/shared/api/`**:
  - `route-handler.ts`: `ApiError(status, message, code?)`, `withApiHandler(handler)` tự động ánh xạ `ApiError`, `ZodError` (400), `SyntaxError` (400), lỗi AI SDK (`getAiFailure` → 408/429/502/503/504 song ngữ theo `Accept-Language`), ẩn stack trace/SQLite path khi trả 500, và luôn gắn `Cache-Control: private, no-store, no-transform`.
  - `http-client.ts`: `apiFetch<T>(url, options)` chuẩn hóa `Content-Type`, truyền `Accept-Language` từ `body.locale`, hỗ trợ `FormData`, và ném `ApiClientError`.
- **`src/shared/` client hooks**: `reader-prefs.ts`, `useEventCallback.ts`, `useStudyTime.ts` (gửi thời lượng đọc tập trung mỗi 30 giây về `POST /api/reading-logs`, có ngưỡng ngắt khi không tương tác 3 phút, tối đa 300s/lần).

---

## 3. Đặc Tả Giao Diện, App Router, Viewers & Trạng Thái Client

### 3.1 Danh Sách Đầy Đủ 23 File Non-API Trong `src/app/`

#### Layouts, Error Boundaries & Global Assets (8 file)
1. `src/app/layout.tsx`: Root layout nạp 3 font cục bộ (`Inter`, `Newsreader`, `JetBrains Mono`), chèn inline script khởi tạo `pw_theme` và `pw_locale` trước khi paint (chống flash theme), bọc toàn bộ ứng dụng trong `AppProvider → SettingsRuntime → AppShell → QuickChatLauncher`.
2. `src/app/globals.css`: Hệ thống biến CSS (919 dòng) cho Tailwind v4, 3 chủ đề `dark`/`light`/`sepia`, KaTeX, `ArtifactTabs.css`, thang z-index và typography.
3. `src/app/error.tsx`: Route-level Error Boundary song ngữ VI/EN với nút thử lại (`reset()`) và quay về trang chủ.
4. `src/app/global-error.tsx`: Root fallback Error Boundary tự render `<html>/<body>` khi chính `layout.tsx` gặp lỗi.
5. `src/app/not-found.tsx`: Trang 404 song ngữ.
6. `src/app/manifest.ts`: Web App Manifest (`/manifest.webmanifest`), `start_url: "/flashcards/review"`, đi kèm 4 PWA shortcuts (Ôn tập, Môn học, Kho ghi chú, Thư viện).
7. `src/app/favicon.ico` & `src/app/icon.svg`: Biểu tượng ứng dụng.

#### 10 Trang App Router & 5 Loading Skeletons (15 file)

| Route URL | Files | Render | Mô tả chức năng & Module gắn kết |
|---|---|---|---|
| `/` | `page.tsx` | Server | **Dashboard tổng quan**: `DashboardWorkspace` (`@/features/dashboard`) hiển thị KPI, chuỗi ngày học, biểu đồ nhiệt 84 ngày, điểm yếu, tài liệu gần đây, môn học sắp thi. |
| `/library` | `page.tsx` | Client | **Thư viện tài liệu**: Upload đa tệp, nhập URL/Web JS, nhập YouTube & Audio/Video, lọc theo loại/thư mục, tìm kiếm không dấu, xóa tài liệu. |
| `/reader/[id]` | `page.tsx`, `loading.tsx` | Server (`force-dynamic`) | **Không gian đọc Split-Pane**: Tải trực tiếp tài liệu, highlights, notes, bookmarks từ SQLite; hỗ trợ `?unit`, `?tab`, `?noteId`; gắn `SplitPaneWorkspace`. |
| `/courses` | `page.tsx` | Client | **Danh sách Môn học**: Quản lý CRUD môn học, đếm ngược ngày thi, tìm kiếm, `?new=1`. |
| `/courses/[id]` | `page.tsx`, `loading.tsx` | Client | **Course Notebook 3 cột**: `CourseNotebookWorkspace` (Sources – Chat/Inline Doc Stage – Course Studio). |
| `/notes` | `page.tsx`, `loading.tsx` | Client | **Obsidian Vault & Infinite Canvas**: `VaultWorkspace` (`@/features/notes`) quản lý thư mục, ghi chú đa tab, Canvas whiteboard, Force Graph, đồng bộ cục bộ. |
| `/flashcards` | `page.tsx`, `loading.tsx` | Client | **Quản lý & Ôn tập FSRS toàn cục**: Hàng đợi thẻ đến hạn, `FlashcardReviewSession`, unbury-all, xuất Anki `.apkg`/TSV. |
| `/flashcards/review` | `page.tsx` | Client | **Chế độ Ôn tập Di động / PWA**: `MobileReviewDeck` tối ưu cảm ứng, hỗ trợ lọc `?documentId=...`. |
| `/chat` | `page.tsx`, `loading.tsx` | Server | **AI Chat Studio độc lập**: `StandaloneChatWorkspace` với Projects, Assistants, Compare Mode, Artifact Split-Pane; hỗ trợ `?session`, `?new=1`, `?architect`. |
| `/settings` | `page.tsx` | Client | **Trung tâm Cài đặt**: `SettingsWorkspace` quản lý AI Providers, 29 AI Tasks, Profiles, Overrides, Appearance, Keybindings, Diagnostics. |

### 3.2 Layout Shell, Điều Hướng & Shared UI Primitives

- **`AppShell` & `SideNav` / `TopNav`** (`src/components/layout/`):
  - `PRIMARY_NAV_ITEMS`: `/library`, `/courses`, `/notes`, `/flashcards`, `/chat`, cộng `SETTINGS_NAV_ITEM` (`/settings`) và `QUICK_CREATE_ACTIONS` (upload, ghi chú mới, chat mới, môn học mới).
  - `AppShell` bọc mọi route trừ `/reader/[id]` (dùng toàn màn hình `SplitPaneWorkspace`). Các trang full-bleed gồm `/chat`, `/notes`, `/courses/[id]`.
  - `SideNav` desktop rộng `238px` (thu gọn `58px`, lưu `pw_sidebar_collapsed`), có mobile drawer (`MobileNavDrawer`) và **Command Palette** (`Ctrl+K`) tìm mờ đồng thời Trang, Thao tác nhanh, tối đa 30 Tài liệu, 20 Môn học, 25 Ghi chú, Theme và Ngôn ngữ.
- **`SplitPaneWorkspace`** (`src/components/layout/SplitPaneWorkspace.tsx`):
  - Dùng `react-resizable-panels` với tỷ lệ cấu hình (`readerDefaultSplitRatio`), cho phép **đảo vị trí 2 khung** (`swapped`), thu gọn Studio (`studioCollapsed`), chuyển đổi 1-panel trên mobile, và nổi các thẻ `SelectionQuickCard[]`, `HighlightPopover`, `VisionQuickCard`, `ImageOcclusionEditorModal`.
- **`RichMarkdown`** (`src/components/shared/RichMarkdown.tsx`):
  - Quy chuẩn dùng chung toàn app (cấm cấu hình `ReactMarkdown` riêng).
  - Pipeline: `transformObsidianMarkdown` → `ReactMarkdown` (`remark-gfm`, `remark-math`, `rehype-katex`) → `CodeBlock` (`highlight.js` lazy loader + phát hiện sơ đồ ASCII + xem trước SVG an toàn qua `<img src="data:image/svg+xml,...">`) + `MermaidBlock` (hàng đợi render `mermaid-queue.ts`, pan/zoom tương tác, tìm node, chỉnh sửa cây, chế độ che nhãn Active Recall, xuất PNG/SVG/JSON Canvas, sửa lỗi cú pháp bằng AI) + `MarkdownCallout` (`> [!callout]`) + liên kết `[[wikilinks]]`, `![[embeds]]` chống vòng lặp, `[[unit:N|Label]]`, `[[doc:id]]`, `#tags`.

### 3.3 Hệ Thống Trình Đọc Đa Định Dạng (`src/components/viewer/`)

`DocumentViewer.tsx` là vỏ trình đọc thống nhất cung cấp `ReaderToolbar`, thanh tìm kiếm kép `DocumentFindBar` (**Exact** chính xác & **Smart Hybrid** ngữ nghĩa), ngăn kéo trái 3 tab (`TOC`, `Bookmarks`, `Highlights`) và `SelectionController`. Các renderer được code-split động và đăng ký qua `documentViewerRegistry`:

| Định dạng (`fileType`) | Component chính | Công nghệ & Tính năng đặc trưng |
|---|---|---|
| `pdf` | `PdfViewer`, `PdfPages`, `PdfPageCanvas`, `PdfHighlightLayer`, `PdfOcrBanner` | `pdfjs-dist` streaming `/api/documents/[id]/file`; cuộn ảo hóa (overscan 2 trang) giữ nguyên vị trí khi zoom (`0.6x–2.5x`, lưu riêng từng tài liệu); highlight chữ & highlight vùng; **Vision Region Snip** cắt vùng gửi AI; banner **On-demand Vision OCR** (từng trang hoặc hàng loạt); chụp ảnh trang hiện tại cho Chat. |
| `md` (YouTube) | `VideoStudyViewer`, `VideoPractice`, `VideoTutor` | Đăng ký `youtube-study` khi có `mediaMeta` YouTube. Nhúng YouTube IFrame (tự fallback khi lỗi 5) + tùy chọn ghép file video cục bộ đồng bộ timestamp; chế độ phát `continuous` / `pause` cuối unit / `repeat` lặp đoạn; transcript tự cuộn click `[mm:ss]` để nhảy; luyện tự kiểm tra `VideoPractice`. |
| `md`, `txt` | `MarkdownViewer`, `MarkdownSectionCard` | Render phân lô (8 section/lô + `IntersectionObserver`), `RichMarkdown` (KaTeX, Mermaid, CodeBlock), DOM highlight, điều chỉnh typography, nút tạo ghi chú nhanh theo đoạn. |
| `pptx` | `PptxViewer`, `PptxOriginal`, `PptxSlideCard` | 2 chế độ: **Original Slide** qua `@wisdomgarden/pptx-renderer/browser` bọc trong **Shadow DOM** cô lập (cắt liên kết ngoài, lazy mount 600px, font nhúng & tự co giãn) và **Indexed Text** (tự bật khi tìm kiếm/highlight). Hỗ trợ Vision trên từng ảnh slide & hiển thị speaker notes. |
| `html`, `epub`, `docx`, Web URL | `HtmlSectionViewer`, `HtmlRichContent` | Render phân lô, làm sạch bằng `sanitizeRichHtml`, tách `<pre>` và `div.mermaid` thành `CodeBlock`/`MermaidBlock` tương tác, hỗ trợ highlight xuyên thẻ inline và huy hiệu `sourceUrl`. |
| `xlsx`, `csv` | `SpreadsheetViewer` | Đa tab sheet, lọc văn bản & cột, sắp xếp nhận diện số, phân trang 200 dòng, chọn nhiều dòng để Copy TSV hoặc **Ask AI**, tự nhảy đến dòng trích dẫn (`R<n>`). |
| `code` (gồm `.ipynb`) | `CodeDocumentViewer` | Tô màu cú pháp `highlight.js` theo từng dòng (unit 250 dòng hoặc cell Jupyter), nhảy nhanh ký hiệu/cell theo TOC, render cell Markdown bằng `RichMarkdown`, hiển thị output cell. |
| `image` | `ImageStudyViewer` | Kéo pan, zoom `25%–400%`, xoay 90°, ghép `AttachmentPanel` xem trích xuất AI Vision. |
| `audio`, `video` (cục bộ) | `LocalMediaViewer` | HTML5 `<audio>`/`<video>` hỗ trợ Range streaming, tốc độ phát `0.5x–2x`, tự lưu `duration`, transcript đồng bộ `[mm:ss]`. |
| `file` (dự phòng) | `GenericFileViewer` | Hiển thị tên file, MIME, kích thước, xem trước text thô & `AttachmentPanel`. |

### 3.4 Themes, Appearance, Phím Tắt & Toàn Bộ Client Storage Keys

- **Themes & Typography**: 3 giao diện `dark` (mặc định), `light`, `sepia` (đồng bộ `data-theme` trên `<html>` và `/api/settings/app`); hỗ trợ `followSystemTheme`, 6 màu nhấn preset + màu hex tùy chỉnh (`--accent`), mật độ UI (`uiDensity`), font ứng dụng (`appFontFamily`), `reducedMotion`, và typography đọc (`fontSize: 17`, `lineHeight: 1.75`, `fontFamily: serif|sans|mono`).
- **Phím tắt toàn cục (có thể ánh xạ lại & phát hiện xung đột trong Settings)**: `Ctrl+K` (Command Palette), `Alt+C` (Quick Chat Drawer), `/` (Focus tìm kiếm Settings), `Ctrl+B` (Ẩn/hiện Sidebar), `Alt+N` (Ghi chú mới / Quick Capture trong Reader), `Alt+Shift+C` (Chat mới), `Alt+R` (Bắt đầu ôn Flashcard), `Alt+T` (Xoay vòng Theme).
- **Phím tắt theo ngữ cảnh**: Reader (`Ctrl/Cmd+F`, `Alt+←/→`, `B` bookmark, `Esc`); Course Notebook (`Ctrl/Cmd+[`, `Ctrl/Cmd+]`, `Esc`); Vault (`Ctrl/Cmd+Shift+K` / `Ctrl/Cmd+P` Quick Switcher, `Alt+←/→`); Artifact Studio (`Ctrl+S`, `Ctrl+Z`/`Ctrl+Shift+Z`/`Ctrl+Y`, `Ctrl+D`/`Ctrl+R`, `Ctrl+F`/`Ctrl+H`, `Ctrl+Enter`, phím mũi tên trình chiếu).

**Danh sách đầy đủ toàn bộ 22 khóa `localStorage`, 1 khóa `sessionStorage` và 1 Cookie** *(không được đổi tên tùy tiện để giữ tương thích ngược)*:

| Lưu trữ | Khóa | Mục đích |
|---|---|---|
| Cookie | `pw_locale` | Lưu locale (`vi`/`en`, `Max-Age=31536000; SameSite=Lax`) cho SSR. |
| `localStorage` | `pw_theme`, `pw_locale`, `pw_typography` | Giao diện, ngôn ngữ và kiểu chữ đọc (`AppProvider`). |
| `localStorage` | `pw_sidebar_collapsed` | Trạng thái thu gọn `SideNav` (`"1"`/`"0"`). |
| `localStorage` | `pw_split_layout_v1`, `pw_split_layout_swapped_v1` | Tỷ lệ chia khung Reader (thường & đảo chiều). |
| `localStorage` | `pw_reader_prefs_v1`, `pw_reader_pdf_scale_by_doc_v1` | Tùy chọn trình đọc & mức zoom PDF theo từng tài liệu (LRU tối đa 100 doc). |
| `localStorage` | `pw_quick_ai_card_layout_v1` | Vị trí/kích thước thẻ Quick AI nổi. |
| `localStorage` | `pw_chat_marks_v1:<sessionId>` | Tin nhắn đã đánh dấu trong phiên chat. |
| `localStorage` | `pw_standalone_active_session_v1` | Phiên Standalone Chat đang mở gần nhất. |
| `localStorage` | `pw_course_notebook_layout_v1`, `pw_course_research_layout_v1` | Bố cục 3 cột & chế độ nghiên cứu trong Course Notebook. |
| `localStorage` | `pw_exam_draft_v1:<courseId>:<sessionId>` | Tự động lưu nháp đáp án đề thi môn học chưa nộp. |
| `localStorage` | `pw_dash_get_started_dismissed` | Cờ đã ẩn thẻ hướng dẫn khởi đầu trên Dashboard. |
| `localStorage` | `pw_canvas_prefs_v1`, `pw_canvas_cam_v1`, `pw_canvas_scratchpad_v1` | Cài đặt Canvas, vị trí camera `{x,y,zoom}` theo từng canvas và scratchpad. |
| `localStorage` | `pw_canvas_enabled_compiled_packs_v1`, `pw_canvas_shape_packs_v1`, `pw_canvas_shape_packs_migrated_db_v1`, `pw_canvas_custom_stencils_v1` | Bật/tắt compiled shape packs, cache/migration custom packs. |
| `sessionStorage` | `pw_exam_selected_v1:<courseId>` | Phiên thi thử đang chọn trong tab Course Exam. |

### 3.5 Kiến Trúc Đa Ngôn Ngữ (`src/lib/i18n/`)

- **Ngôn ngữ hỗ trợ**: `vi` (chuẩn gốc) và `en`.
- **13 Namespace files mỗi ngôn ngữ** (`src/lib/i18n/locales/{vi,en}/`): `chat.ts` (~428 khóa, gộp `visuals.ts`), `coach.ts` (~54), `common.ts` (~257), `courses.ts` (~136), `dashboard.ts` (~62), `extensions.ts` (~88, xuất riêng thành `extensionTranslations`), `flashcards.ts` (~30), `mindmap.ts` (~52), `notes.ts` (~354), `quiz.ts` (~17), `reader.ts` (~96), `settings.ts` (~369), `visuals.ts` (~39). Tổng cộng hơn **1.980 chuỗi bản địa hóa**.
- **An toàn kiểu lúc biên dịch**: 12 file `en/*.ts` dùng `as const satisfies Record<keyof typeof vi<Ns>, string>` và `en/extensions.ts` dùng `: typeof viExtensions`. Bất kỳ khóa nào thiếu hoặc sai chính tả ở bản tiếng Anh sẽ khiến `npm run typecheck` báo lỗi ngay lập tức.

---

## 4. Đặc Tả Chi Tiết 18 Feature Slices

Toàn bộ logic nghiệp vụ nằm trong `src/features/<feature>/` (tổng 18 thư mục). Dưới đây là đặc tả đầy đủ từng feature theo 4 nhóm miền nghiệp vụ:

### 4.1 Nhóm Đọc & Nạp Tài Liệu (`library`, `workspace`, `toc`, `bookmarks`, `vision`)

1. **`library` (`src/features/library/`, 23 file, dual barrel)**
   - **Vai trò**: Cổng nạp tài liệu đa kênh vào thư viện và tìm kiếm thư viện không dấu (`normalizeLibraryText`).
   - **Luồng chính**:
     - Upload nhiều tệp chịu lỗi từng tệp (`uploadFiles`, tối đa 100 MB/route upload, 64 MB giới hạn middleware).
     - Nhập Web URL (`importLibraryUrl`): kiểm tra SSRF + chặn redirect độc hại (tối đa 10 MB), phát hiện paywall/challenge, 3 chế độ `static` / `auto` (tự động thử lại bằng Playwright nếu trang SPA rỗng) / `javascript`.
     - Nhập YouTube & Media (`importMedia`, `import-video.ts`, `speech.ts`, `video-analysis.ts`): thử lần lượt phụ đề công khai (`captionTracks`) → bảng Show transcript qua Playwright cách ly (`youtube-panel.ts`, timeout 35s) → chuyển lời nói thành văn bản theo từng đoạn tối đa 3 phút (tối đa 120 clip, hỗ trợ tiếp tục lại nếu hủy giữa chừng trong cùng tab, `/api/documents/video-transcription`) hoặc phân tích hình ảnh + lời nói bằng Gemini (`video-analysis.ts`), hoặc nhập transcript thủ công (SRT/VTT/TXT). Gom nhóm thành các đơn vị học ~75 giây.

2. **`workspace` (`src/features/workspace/`, 10 file, client barrel)**
   - **Vai trò**: Nhạc trưởng điều phối không gian `/reader/[id]`.
   - **Kiến trúc state**: Tách 3 React Context (`WorkspaceContext`, `WorkspaceReadingContext`, `WorkspaceLayoutContext`) để tránh re-render lan truyền khi cuộn trang.
   - **Năng lực**: Quản lý 6 Studio tabs tải lười (`chat`, `notes`, `flashcards`, `quiz`, `mindmap`, `coach` có `warmStudioTab` khi hover), lịch sử điều hướng (`Alt+←/→`), chồng thẻ Quick AI nổi, capture Vision, tạo nhanh ghi chú `Alt+N`, tự động cập nhật `currentUnit`/`readingProgress`, gửi nhịp `useStudyTime`, và đăng ký callback chụp ảnh trang PDF hiện tại cho Chat.

3. **`toc` (`src/features/toc/`, 9 file, dual barrel)**
   - **Vai trò**: Quản lý Mục lục 2 tầng và đồng bộ heading cho RAG.
   - **Luồng chính**:
     - Tầng 1 (`mode: "algorithm"`): Đọc lại tệp gốc trên đĩa và ánh xạ an toàn các mục TOC lên dải `unitIndex` hiện có (`remapTocToExistingUnits`) để không làm lệch vị trí highlights/notes/flashcards đã lưu.
     - Tầng 2 (`mode: "ai"`): Gửi tóm tắt khung cấu trúc cho tác vụ `tocExtraction` (`generateStructuredJson`).
     - Chỉnh sửa thủ công (`PUT /api/documents/[id]/toc`): gắn `source: "manual"`. Mọi thay đổi đều cập nhật nguyên tử `documents.tocJson`, đồng bộ lại đường dẫn phân cấp `document_chunks.heading`, đánh dấu `embeddingStale = 1` cho các chunk đổi heading và xóa bản ghi vector cũ.

4. **`bookmarks` (`src/features/bookmarks/`, 5 file, dual barrel)**
   - **Vai trò**: Đánh dấu vị trí theo đơn vị tài liệu (mỗi cặp `(documentId, unitIndex)` có một bookmark kèm tiêu đề và ghi chú ngắn), hỗ trợ upsert và phím tắt `B`.

5. **`vision` (`src/features/vision/`, 9 file, dual barrel)**
   - **Vai trò**: Thị giác đa phương thức (Multimodal QA) và OCR trang PDF theo yêu cầu.
   - **Luồng chính**:
     - **Vision Region / Slide QA** (`runVisionAnalysis`): Nhận ảnh cắt PNG/JPEG từ PDF Region Snip hoặc ảnh slide PPTX, kiểm tra năng lực `supportsVisionModel`, kết hợp ngữ cảnh text của unit hiện tại cho 4 hành động (`explain_diagram`, `extract_table_latex`, `create_flashcard`, `custom`). Thẻ `VisionQuickCard` hỗ trợ tiếp tục hỏi trong Chat, lưu vào Note, tạo Flashcard hoặc chuyển thẳng sang `ImageOcclusionEditorModal`.
     - **On-Demand PDF Page OCR** (`ocrPdfPageWithVision`): Chuyển trang PDF scan thành Markdown + LaTeX sạch, thay thế `document_chunks` của trang đó, đánh số lại `chunk_index` theo thứ tự unit, cập nhật `scannedPagesJson`/`ocrStatus` và kích hoạt lập chỉ mục embedding bổ sung (`missingOnly: true`).

### 4.2 Nhóm Học Tập Chủ Động & Phân Tích (`dashboard`, `flashcards`, `quiz`, `mindmap`, `coach`)

6. **`dashboard` (`src/features/dashboard/`, 13 file, dual barrel)**
   - **Vai trò**: Trang chủ học tập (`/`).
   - **Dữ liệu tổng hợp (`getDashboardSummary`)**: Thời gian học hôm nay so với `dailyGoalMinutes`, chuỗi streak hiện tại & kỷ lục (có 1 ngày ân hạn hôm qua), chuỗi hoạt động 84 ngày (12 tuần), số thẻ FSRS đến hạn/chờ hạn & tỷ lệ ghi nhớ 7 ngày, 4 tài liệu mở gần nhất, top 4 điểm yếu từ tối đa 8 tài liệu đang học (phân loại nguyên nhân `quiz` / `feynman` / `flashcards`), 4 môn học ưu tiên theo `examDate` gần nhất, 4 ghi chú gần đây/đã ghim, nút mở Daily Note hôm nay và thẻ khởi đầu có thể ẩn (`pw_dash_get_started_dismissed`).

7. **`flashcards` (`src/features/flashcards/`, 30 file, dual barrel)**
   - **Vai trò**: Hệ thống thẻ ghi nhớ lặp lại ngắt quãng FSRS-6 hoàn chỉnh.
   - **3 loại thẻ**: `qa` (Hỏi–Đáp), `cloze` (Điền khuyết `{{cN::answer::hint}}` hỗ trợ LaTeX lồng ngoặc), `image_occlusion` (Che vùng trên ảnh lưu tại `data/note-assets/occ_*.ext`, sinh N thẻ anh em dùng chung `siblingGroupId` với chế độ `hide_all_guess_one` / `hide_one_guess_one`).
   - **Cơ chế sư phạm**: Giới hạn thẻ mới (`dailyNewLimit` mặc định 20) & thẻ ôn tập (`dailyReviewLimit` mặc định 150) toàn tài khoản kèm nút học thêm (`extraNew`/`extraReview`), chôn thẻ anh em (`burySiblings`), phát hiện thẻ khó nhớ (`isLeech` khi vượt `leechThreshold` mặc định 5, có thể đánh dấu hoặc tạm ẩn `isSuspended`), hoàn tác lượt chấm (`undo_review` nhờ `previous_state_json`), AI Assist (`hint`, `grade_recall`, `rewrite_leech`, `distill_mistake`), chống trùng lặp thẻ (`isDuplicateCard`), và giao diện PWA di động (`/flashcards/review`).

8. **`quiz` (`src/features/quiz/`, 15 file, dual barrel)**
   - **Vai trò**: Kiểm tra hiểu biết sâu và luyện khắc phục điểm yếu.
   - **5 phạm vi sinh đề**: `unit`, `range`, `book`, `notes`, `mistakes` (tổng hợp câu sai từ quiz trước + thẻ flashcard hay quên + Feynman check điểm thấp).
   - **4 cấp độ Bloom**: `understand`, `apply`, `case_study`, `adaptive_mix`; 3 dạng câu hỏi (`mcq`, `open`, `mixed`).
   - **Chấm điểm chuẩn xác (`grading.ts`)**: MCQ chấm tất định kèm giải thích từng phương án nhiễu; câu tự luận chấm bởi AI dựa trên trích đoạn nguồn của đúng unit; nếu AI lỗi khi chấm câu tự luận, đánh dấu rõ `gradingStatus: "failed"` (không trừ vào `maxScore` hay điểm Mastery) và hỗ trợ chấm lại riêng câu lỗi (`retryAttemptId`) + tạo nhanh Flashcard từ câu sai.

9. **`mindmap` (`src/features/mindmap/`, 13 file, dual barrel)**
   - **Vai trò**: Tóm tắt cấu trúc & Sơ đồ tư duy tương tác.
   - **4 định dạng**: `overview`, `study_guide`, `glossary`, `cheatsheet` cho phạm vi `unit` hoặc `book` (có cache trong bảng `summaries`).
   - **Tương tác nâng cao**: Phân tích AST Mermaid thành cây (`parseMermaidToTree`), sửa tên/thêm nhánh con/xóa nhánh/đổi hướng `LR`/`TD`, tự sửa lỗi cú pháp Mermaid bằng AI (`repairSummaryMermaid`), **chế độ Active Recall Occlusion** che nhãn node để click tự kiểm tra, xuất thẳng sang Note Markdown hoặc JSON Canvas (`convertTreeToJsonCanvas`).

10. **`coach` (`src/features/coach/`, 5 file, client barrel)**
    - **Vai trò**: Huấn luyện viên học tập trong tab Coach của Reader.
    - **Tính năng**: Hiển thị 4 KPI (Mastery/Tentative, Coverage %, Weak Spots, Due Cards + 7d Retention), lộ trình học thích ứng lấp đầy số phút còn lại trong ngày (`studyPlan` + `optionalSteps`), điểm Feynman toàn tài liệu, bản đồ Mastery từng Unit kèm nút hành động trực tiếp (Remedial Quiz, Ask Tutor, Nhảy tới Unit, Mở Notes), và thẻ trạng thái/tái lập chỉ mục Vector RAG (`missingOnly` hoặc toàn bộ).

### 4.3 Nhóm Tri Thức, Khóa Học & Sáng Tạo (`notes`, `courses`, `artifacts`)

11. **`notes` (`src/features/notes/`, 252 file, dual barrel — Slice lớn nhất)**
    - **Trình soạn thảo**: Xây dựng trên **CodeMirror 6** (`ObsidianEditor.tsx`), *không phải TipTap*. Hỗ trợ 4 chế độ (`live`, `source`, `split`, `reading`), Live Preview nội tuyến (KaTeX, Mermaid, ảnh, checkbox, wikilink), menu `/` slash command, tự gợi ý `[[` / `#` / `#^`, bubble menu AI khi bôi đen, dán/kéo thả ảnh (`/api/notes/assets`), và ngưỡng an toàn file lớn (`5 MB` UTF-8).
    - **Obsidian Knowledge Vault**: Thư mục lồng nhau (`note_folders`), mở đa tab + chia đôi màn hình, Daily Notes tự động theo ngày, YAML frontmatter properties & aliases, liên kết 2 chiều (`note_links`: backlinks, unlinked mentions, tự cập nhật link khi đổi tên ghi chú), **Force Graph** tương tác (`VaultGraphView`), bộ truy vấn Vault (`path:`, `tag:`, `file:`, `content:`, `alias:`, `property:`, `link:`, `task:open|done|any`, `is:pinned|daily|linked`) hỗ trợ chuyển kết quả thành Canvas (**Query-to-Canvas**), xuất/nhập Vault ZIP chuẩn Obsidian và đồng bộ 2 chiều với thư mục cục bộ (`vault-sync-service.ts`).
    - **Infinite JSON Canvas + draw.io Studio Whiteboard** (~110 file): Hỗ trợ đa trang (`pwPages`), nhiều lớp (`pwLayers`), tới 2.000 node / 6.000 cạnh / 10 MiB JSON. Hỗ trợ 4 loại node chuẩn JSON Canvas 1.0 (`text`, `file`, `link`, `group`) mở rộng thêm ghi chú/tài liệu/highlight liên kết, bảng động (`CanvasTableData`), hình tham số, vẽ tự do, custom stencils, khung trình chiếu slide, thước kẻ/đường gióng, Minimap, Scratchpad. Tích hợp **engine tương thích draw.io** (`codec-drawio.ts`, import/export `.drawio` XML, line jumps, perimeter, constraints, PNG nhúng metadata, HTML export), **9 mẫu Canvas có sẵn** (`concept_map`, `comparison`, `cornell`, `flowchart`, `mindmap`, `architecture`, `swimlane`, `uml_class_diagram`, `erd_schema`), Mermaid ↔ Canvas, 103 bộ compiled shape packs + custom shape packs lưu SQLite, và **Canvas AI** (`synthesize`, `expand`, `generate_flashcards`, `generate_diagram`).
    - **Note AI, Feynman Check & Cross-Doc Synthesis**: Tinh chỉnh/tóm tắt/soạn từ unit/tổng hợp highlight, chấm điểm Feynman 0–100 (lưu bảng `feynman_checks`), viết lại/giải thích đoạn chọn, mở rộng/đơn giản hóa node Mermaid, và tổng hợp so sánh hoặc sinh flashcard xen kẽ từ nhiều ghi chú/tài liệu (`/api/notes/cross-doc`).

12. **`courses` (`src/features/courses/`, 79 file, dual barrel)**
    - **Vai trò**: Không gian học tập đa tài liệu theo mô hình NotebookLM (`/courses/[id]`).
    - **Bố cục 3 cột co giãn**:
      - *Cột Trái (Sources)*: Gắn tài liệu với vai trò (`core`, `slides`, `paper`, `reference`), nhóm nguồn (`groupName`), ghi chú nguồn, tự sinh Source Guide từng tài liệu, **Web Discovery** (tìm kiếm Academic/Wiki/YouTube/Web & nhập nhanh) và **Deep Research** streaming.
      - *Cột Giữa (Course Chat & Document Stage)*: Chat RAG xuyên tài liệu có trích dẫn bấm xem ngay trích đoạn nguồn, cấu hình persona notebook (`tutor`, `critic`, `exam`, `executive`, `custom`), 8 slash commands riêng và `@mention` nguồn/nhóm.
      - *Cột Phải (Course Studio)*: **15 loại Studio Artifact** (`note`, `study_guide`, `briefing`, `faq`, `comparison`, `mindmap`, `audio`, `knowledge_graph`, `study_plan`, `slide_deck`, `data_table`, `infographic`, `timeline`, `interactive_report`, `slide_overview`). Hỗ trợ chuyển ngược Studio item thành tài liệu nguồn (`convert-source`) hoặc xuất sang Vault Notes (`export-note`).
    - **Interactive Audio Overview & Narrated Slides**: Sinh kịch bản đối thoại 2 host có trích dẫn nguồn, tổng hợp giọng đọc lai (AI TTS lưu `data/course-audio/` có Range streaming hoặc Browser SpeechSynthesis fallback), hỗ trợ **Ask Hosts** đặt câu hỏi cắt ngang ngay tại lượt thoại đang nghe (`/audio/ask`), và thuyết minh từng slide (`/narrate`).
    - **Đề thi thử & Lộ trình môn học**: Phiên thi thử bền vững (`course_exam_sessions`) có tự lưu nháp `localStorage`, sinh flashcard xuyên tài liệu (preview → commit), đồ thị tri thức (`knowledge_graph_json`) và kế hoạch học tập có trọng số (`study_plan_json`).

13. **`artifacts` (`src/features/artifacts/`, 83 file, dual barrel)**
    - **Vai trò**: Studio tạo, chỉnh sửa tương tác, lưu phiên bản và xuất tệp cho **22 `ArtifactKind`**: `whiteboard`, `chart`, `latex`, `flashcards`, `html`, `react`, `svg`, `mermaid`, `markdown`, `csv`, `json`, `yaml`, `xml`, `xlsx`, `docx`, `pptx`, `pdf`, `ics`, `zip`, `image`, `audio`, `code` (kèm 16 starter templates).
    - **Bộ biên tập Office tích hợp**:
      - *DOCX (`ArtifactWord`)*: Dùng **TipTap 3** (`StarterKit`, `TextStyleKit`, `Highlight`, `TextAlign`, `TableKit`), hỗ trợ khổ giấy A4/Letter, lề, header/footer, ngắt trang `Ctrl+Enter`, gộp/tách ô bảng, chèn ảnh (crop/khóa tỷ lệ), biểu đồ gốc chỉnh sửa được, Tìm/Thay thế `Ctrl+F`/`H`, nhập/xuất `.docx` nhị phân và in PDF.
      - *XLSX/CSV (`ArtifactSpreadsheetEditor`)*: Engine công thức sống **26 hàm** (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `PRODUCT`, `MEDIAN`, `ABS`, `ROUND`, `IF`, `IFERROR`, `AND`, `OR`, `NOT`, `SUMIF`, `COUNTIF`, `AVERAGEIF`, `VLOOKUP`, `LEN`, `TRIM`, `LOWER`, `UPPER`, `CONCAT`, `CONCATENATE`), tham chiếu chéo sheet, `Ctrl+D`/`R` kéo công thức tôn trọng neo `$`, định dạng có điều kiện, đóng băng khung, tiền tệ VND, xuất `.xlsx` (tối đa 20 sheet × 10.000 dòng × 100 cột).
      - *PPTX (`ArtifactSlideEditor`, `ArtifactSceneEditor`)*: Trình dựng slide phân lớp SVG với theme, layout, speaker notes, chọn nhiều đối tượng, căn lề/phân bố, hiệu ứng chuyển slide (`fade`/`push`/`wipe`), ẩn slide, chế độ trình chiếu và nhập/xuất `.pptx` (tối đa 60 slide).
    - **Web/React Sandbox & Visuals**: Iframe `srcDoc` bật/tắt Strict CSP vs Trusted CDN CSP, biên dịch React ESM + Babel Standalone, cầu nối console/error `postMessage`, khung thiết bị Desktop/Tablet/Mobile, nút 1-click AI Fix, SVG Design Studio (tự phát hiện tràn chữ, xuất PNG/SVG), 9 loại Chart đa chuỗi, Whiteboard, Interactive Flashcards, CodeMirror 6 + Diff View, Data Tree (JSON/YAML/XML), ICS Calendar và quản lý lịch sử phiên bản trong `chat_artifact_revisions` (giới hạn 1 MB thường / 6 MB Office).

### 4.4 Nhóm AI Agent, Mở Rộng, Cài Đặt & Xác Thực (`chat`, `standalone-chat`, `chat-extensions`, `settings`, `auth`)

14. **`chat` (`src/features/chat/`, 140 file, dual barrel)**
    - **Vai trò**: Trợ lý AI gắn tài liệu trong Reader + hạ tầng lõi dùng chung cho Agentic Chat toàn ứng dụng.
    - **Năng lực**: Phạm vi `unit` hoặc `book`, tự theo trang đang đọc (`followPage`), chụp ảnh trang PDF hiện tại, 4 chế độ gia sư (`standard`, `socratic`, `intuitive`, `exam`), cây phân nhánh tin nhắn (`parent_message_id`, `branch_index`, `is_active_branch`), chạy nền có thể kết nối lại qua `runId` (`run-manager.ts`), nén hội thoại (`rolling_summary`), Agentic Harness (DoomLoopGuard, context budget, tool output offload, approval checkpoints, subagent delegation), khôi phục tool call DSML/XML, File Generation Engine (sinh file tải xuống DOCX/PDF/PPTX/XLSX/EPUB/LaTeX/RTF/ICS/ZIP), Skills (7 built-in + import/export ZIP), MCP Client (HTTP/SSE/stdio), và v1 JSON plugins.

15. **`standalone-chat` (`src/features/standalone-chat/`, 77 file, dual barrel)**
    - **Vai trò**: Studio AI Chat toàn workspace (`/chat`) và ngăn kéo `QuickChatLauncher` (`Alt+C`) mở từ mọi trang.
    - **Điểm khác biệt so với Document Chat (`chat`)**: Hoạt động xuyên toàn bộ thư viện thay vì 1 tài liệu; quản lý **Projects** (system prompt + tệp ghim), **Assistants** (preset + tùy biến), `@mention` tài liệu/ghi chú/môn học (ngân sách ngữ cảnh 24.000 ký tự), **Compare Mode** so sánh song song 2 model trên cùng prompt (`CompareMessagePair`), **Voice I/O** (`useVoiceIO`), **Artifact Split-Pane**, bộ nhớ người dùng bền vững (`remember_user_fact`/`search_user_memory`), xuất/xóa hàng loạt hội thoại, và `ChatSettingsModal` 10 tab.

16. **`chat-extensions` (`src/features/chat-extensions/`, 35 file, dual barrel)**
    - **Vai trò**: Nền tảng mở rộng Chat AI không cần sửa code (**Extension Studio v2**).
    - **5 bộ sưu tập phân tầng `global < project < assistant`**: Custom Tools (7 engine: `lookup`, `template`, `http`, `js_sandbox`, `workflow`, `cli`, `mcp`), Custom Commands & Workflows (biểu mẫu `QuickFill` hoặc cờ `--key=value`, nhánh điều kiện forward-only tối đa 24 bước), Skills tự định tuyến (`skill-router.ts`), Lifecycle Hooks (`before_send`, `before_tool_call`, `after_tool_call`, `after_response`), và Encrypted Secrets giới hạn tên miền (`allowedDomains`).
    - **AI Extension Architect**: Cung cấp bộ meta-tools (`inspect_chat_extensions`, `test_custom_tool_draft`, `propose_upsert_*`) giúp AI tự thiết kế, chạy thử khô (dry-run) và đề xuất cài extension qua thẻ duyệt phân cấp rủi ro (`safe` / `network` / `local_shell`), kèm đồng bộ thư mục plugin cục bộ.

17. **`settings` (`src/features/settings/`, 121 file, dual barrel)**
    - **Vai trò**: Trung tâm cấu hình phân tầng, điều phối AI và chẩn đoán hệ thống (`/settings`).
    - **Cơ chế phân tầng**: `Default < Role/Provider < Global (app_settings) < Course < Document < Explicit Session` (`settings_overrides`), hỗ trợ hợp nhất sâu cho `aiTaskRouting` và `promptTemplateOverrides`.
    - **Tính năng**: Quản lý AI Providers (CRUD, clone, tự dò danh sách model, kiểm tra kết nối Chat & Embedding), **AI Task Studio** cho 29 tác vụ (chỉnh model, fallback chain, tham số, prompt template, chạy kiểm tra trực tiếp), **Profiles** (tùy biến + 3 preset sẵn: `exam-crunch`, `deep-research`, `token-saver`), xuất/nhập JSON tự động tước bí mật (`stripSecretsFromSettings`), tùy biến Appearance, Keybindings, và **Diagnostics** (nhật ký `ai_request_logs`, ước tính chi phí USD, lọc theo tác vụ/trạng thái).

18. **`auth` (`src/features/auth/`, 0 file)**
    - **Trạng thái thực tế (As-Is)**: Thư mục trống (cùng các thư mục con rỗng trong `src/app/api/auth/*`). Phiên bản hiện tại đã gỡ bỏ hệ thống tài khoản đa người dùng, trang đăng nhập và `/api/auth/*` để chuyển hoàn toàn sang mô hình cá nhân local-first bảo vệ bằng Loopback Guard + HTTP Basic Auth trong `src/middleware.ts`.

---
## 5. Đặc Tả Cơ Sở Dữ Liệu (SQLite + Drizzle + FTS5 + `sqlite-vec`)

### 5.1 Kiến Trúc Kết Nối, Pragmas & Bố Cục Lưu Trữ Trên Đĩa

- **Thư mục dữ liệu (`src/db/data-dir.ts`)**: `getDataDir()` phân giải `path.resolve(process.env.PAGEWISE_DATA_DIR?.trim() || "data")`.
- **Singleton Connection (`src/db/index.ts`)**: Lưu trong `globalThis.__pagewiseDb` (`{ sqlite, db, dataDir, vecState }`). Tự đóng và mở lại nếu `PAGEWISE_DATA_DIR` thay đổi (hỗ trợ cô lập test). Cung cấp `getDb()`, `getSqlite()`, `getVecExtensionState()`, `resetDbForTests()`, `resolveUploadFilePath()`.
- **SQLite Pragmas áp dụng ngay khi mở kết nối**:
  - `PRAGMA journal_mode = WAL;`
  - `PRAGMA busy_timeout = 5000;`
  - `PRAGMA synchronous = NORMAL;`
  - `PRAGMA cache_size = -32000;` (~32 MB)
  - `PRAGMA temp_store = MEMORY;`
  - `PRAGMA foreign_keys = ON;`
- **Cấu trúc thư mục `<PAGEWISE_DATA_DIR>`**:
  ```text
  <PAGEWISE_DATA_DIR>/
  ├── pagewise.db            # Cơ sở dữ liệu SQLite chính (+ -wal, -shm)
  ├── .secret                # Khóa mã hóa 64 hex tự sinh (chmod 0600) nếu không đặt PAGEWISE_SECRET
  ├── uploads/               # Tệp tài liệu gốc + <docId>_media/ (ảnh tách từ PPTX) + tệp chat/generated
  ├── note-assets/           # Ảnh chèn ghi chú & ảnh Image Occlusion (occ_*.ext)
  ├── course-audio/          # Tệp âm thanh TTS cho Course Audio Overview
  └── plugins/               # Thư mục đồng bộ Extension Studio cục bộ (tùy chọn)
  ```

### 5.2 Drizzle Migrator, Legacy Baseline Adoption & 27 Migrations

- **Hỗ trợ nâng cấp cơ sở dữ liệu tiền-Drizzle (`adoptLegacyDatabaseIfNeeded`)**: Trước khi chạy `migrate()`, nếu bảng `documents` đã tồn tại nhưng chưa có `__drizzle_migrations`, hệ thống mở transaction, bổ sung an toàn các cột/bảng cũ, chạy `0000_baseline.sql` theo kiểu idempotent (`IF NOT EXISTS`), rồi chèn hash SHA-256 của `0000_baseline.sql` vào `__drizzle_migrations`.
- **An toàn khóa ngoại khi rebuild bảng**: `initDb()` tạm tắt `PRAGMA foreign_keys = OFF` trong lúc chạy `migrate()` (cần thiết cho các migration dựng lại bảng như `0004` và `0015`), sau đó bật lại `PRAGMA foreign_keys = ON`.

| Migration (`drizzle/`) | Nội dung thay đổi chính |
|---|---|
| `0000_baseline.sql` | 14 bảng khởi đầu: `documents`, `document_chunks`, `reading_logs`, `feynman_checks`, `highlights`, `notes`, `flashcards`, `quizzes`, `quiz_attempts`, `summaries`, `chat_sessions`, `chat_messages`, `ai_providers`, `app_settings`. |
| `0001_fts5.sql` | Tạo `document_chunks_fts` + 3 trigger đồng bộ (`ai`, `ad`, `au`). |
| `0002_phase1_ai_foundation.sql` | Tạo `flashcard_reviews`; thêm metadata embedding cho `document_chunks`; thêm `rolling_summary` cho `chat_sessions`. |
| `0003_fts5_upgrade.sql` | Dựng lại `document_chunks_fts` với `tokenize='unicode61 remove_diacritics 2'` (tìm tiếng Việt không dấu). |
| `0004_obsidian_vault.sql` | Tạo `note_folders`, `note_canvases`, `note_links`, `notes_fts` + triggers; dựng lại `notes` với `document_id` nullable, `folder_id`, `aliases_json`, `properties_json`, `daily_date`. |
| `0005` – `0007` | Thêm `ocr_status`/`scanned_pages_json` (`documents`); thêm `sibling_group_id`/`buried_until`/`is_suspended`/`is_leech`/`source_quiz_attempt_id` và `occlusion_json` (`flashcards`). |
| `0008` – `0011` | Tạo `courses`, `course_documents`, `course_exam_sessions`, `bookmarks`; thêm `previous_state_json` (`flashcard_reviews`) và `image_data_url` (`chat_messages`). |
| `0012` – `0013` | Thêm `is_default_vision`/`options_json` (`ai_providers`); tạo `course_chat_sessions`, `course_chat_messages`, `course_studio_items`; thêm `guide_json`/`overview_json`. |
| `0014` – `0016` | Thêm branching (`parent_message_id`, `branch_index`, `is_active_branch`), `parts_json`, `meta_json`, `attachments_json` (`chat_messages`); tạo `chat_assistants`, `chat_projects`; dựng lại `chat_sessions` hỗ trợ standalone; thêm `provider_key`, `models_json` (`ai_providers`). |
| `0017` – `0021` | Tạo `ai_request_logs`, `settings_overrides`, `settings_profiles`, `chat_workspace_files`, `chat_skills`, `chat_mcp_servers`, `custom_shape_packs`. |
| `0022` – `0024` | Tạo `chat_run_checkpoints`, `chat_artifact_revisions`, `chat_plugins`. |
| `0025` – `0026` | Tạo `chat_custom_commands`, `chat_custom_tools`, `chat_extension_secrets`, `chat_hooks`; mở rộng `chat_plugins`/`chat_skills`; thêm `media_meta_json` (`documents`), `group_name`/`notes` (`course_documents`), `notebook_config_json`/`study_plan_json`/`knowledge_graph_json` (`courses`). |

### 5.3 Sơ Đồ Thực Thể – Quan Hệ Tổng Quan (ERD)

```mermaid
erDiagram
    documents ||--o{ document_chunks : has
    documents ||--o{ reading_logs : tracks
    documents ||--o{ highlights : has
    documents ||--o{ bookmarks : has
    documents ||--o{ feynman_checks : scores
    documents ||--o{ flashcards : owns
    documents ||--o{ quizzes : owns
    documents ||--o{ summaries : caches
    documents |o--o{ notes : links
    documents |o--o{ chat_sessions : scopes
    documents ||--o{ course_documents : joined_in

    note_folders |o--o{ note_folders : nests
    note_folders |o--o{ notes : contains
    note_folders |o--o{ note_canvases : contains
    notes ||--o{ note_links : source_of
    notes |o--o{ note_links : target_of

    flashcards ||--o{ flashcard_reviews : logs
    quizzes ||--o{ quiz_attempts : records

    courses ||--o{ course_documents : organizes
    courses ||--o{ course_exam_sessions : holds
    courses ||--o{ course_chat_sessions : has
    courses ||--o{ course_studio_items : generates
    course_chat_sessions ||--o{ course_chat_messages : contains

    chat_projects |o--o{ chat_sessions : groups
    chat_projects |o--o{ chat_workspace_files : pins
    chat_sessions ||--o{ chat_messages : contains
    chat_sessions ||--o{ chat_workspace_files : attaches
    chat_sessions ||--o{ chat_run_checkpoints : checkpoints
    chat_sessions ||--o{ chat_artifact_revisions : versions

    chat_plugins |o--o{ chat_custom_tools : bundles
    chat_plugins |o--o{ chat_custom_commands : bundles
    chat_plugins |o--o{ chat_hooks : bundles
```

### 5.4 Danh Mục Chi Tiết Toàn Bộ 41 Bảng Drizzle

Tổng cộng **41 bảng quan hệ** chia trên 6 tệp schema trong `src/db/schema/`:

#### A. Nhóm Tài Liệu (`src/db/schema/documents.ts` — 3 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`documents`** | `id` TEXT PK; `title` TEXT NN; `author` TEXT def `''`; `file_type` TEXT NN; `file_name` TEXT NN; `file_path` TEXT NN; `file_size` INT NN def 0; `source_url` TEXT; `total_units` INT NN def 1; `current_unit` INT NN def 1; `reading_progress` REAL NN def 0; `toc_json` TEXT NN def `'[]'`; `media_meta_json` TEXT; `rendered_json` TEXT; `tags_json` TEXT NN def `'[]'`; `folder` TEXT NN def `''`; `ocr_status` TEXT NN def `'none'`; `scanned_pages_json` TEXT NN def `'[]'`; `created_at` INT NN; `last_opened_at` INT NN | PK |
| **`document_chunks`** | `id` INT PK AUTOINCREMENT; `document_id` TEXT NN FK→`documents.id` CASCADE; `chunk_index` INT NN; `unit_index` INT NN; `unit_label` TEXT NN; `heading` TEXT NN def `''`; `content` TEXT NN; `embedding` BLOB; `embedding_model` TEXT NN def `''`; `embedding_dim` INT NN def 0; `embedding_updated_at` INT; `embedding_stale` INT NN def 0 | `idx_chunks_doc (document_id)`, `idx_chunks_doc_unit (document_id, unit_index)` |
| **`reading_logs`** | `id` TEXT PK; `date_key` TEXT NN (`YYYY-MM-DD`); `document_id` TEXT NN FK→`documents.id` CASCADE; `duration_seconds` INT NN def 0; `units_read` INT NN def 0; `updated_at` INT NN | `idx_reading_logs_date (date_key)`, `idx_reading_logs_doc (document_id)` |

#### B. Nhóm Ghi Chú, Vault, Canvas & Stencil (`src/db/schema/notes.ts` — 8 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`highlights`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `color` TEXT NN def `'yellow'`; `selected_text` TEXT NN; `note` TEXT NN def `''`; `unit_index` INT NN def 1; `unit_label` TEXT NN def `''`; `locator_json` TEXT NN def `'{}'`; `created_at` INT NN; `updated_at` INT NN | `idx_highlights_doc (document_id)` |
| **`bookmarks`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `unit_index` INT NN; `unit_label` TEXT NN def `''`; `title` TEXT NN def `''`; `note` TEXT NN def `''`; `created_at` INT NN; `updated_at` INT NN | `idx_bookmarks_doc (document_id)`, `idx_bookmarks_doc_unit (document_id, unit_index)` |
| **`note_folders`** | `id` TEXT PK; `name` TEXT NN; `parent_id` TEXT FK→`note_folders.id` SET NULL; `icon` TEXT NN def `''`; `sort_order` INT NN def 0; `created_at` INT NN; `updated_at` INT NN | `idx_note_folders_parent (parent_id)` |
| **`notes`** | `id` TEXT PK; `document_id` TEXT FK→`documents.id` SET NULL; `folder_id` TEXT FK→`note_folders.id` SET NULL; `title` TEXT NN def `''`; `content` TEXT NN def `''`; `category` TEXT NN def `'general'`; `tags_json` TEXT NN def `'[]'`; `aliases_json` TEXT NN def `'[]'`; `properties_json` TEXT NN def `'{}'`; `daily_date` TEXT (`YYYY-MM-DD`); `unit_index` INT; `unit_label` TEXT NN def `''`; `is_pinned` INT NN def 0; `source_type` TEXT NN def `'manual'`; `created_at` INT NN; `updated_at` INT NN | `idx_notes_doc`, `idx_notes_doc_unit (document_id, unit_index)`, `idx_notes_folder`, `idx_notes_daily_date` |
| **`note_links`** | `id` TEXT PK; `source_note_id` TEXT NN FK→`notes.id` CASCADE; `target_note_id` TEXT FK→`notes.id` SET NULL; `target_doc_id` TEXT FK→`documents.id` SET NULL; `target_title` TEXT NN def `''`; `target_heading` TEXT NN def `''`; `alias` TEXT NN def `''`; `link_type` TEXT NN def `'wikilink'`; `context_snippet` TEXT NN def `''`; `created_at` INT NN | `idx_note_links_source`, `idx_note_links_target_note`, `idx_note_links_target_doc`, `idx_note_links_target_title` |
| **`note_canvases`** | `id` TEXT PK; `title` TEXT NN; `folder_id` TEXT FK→`note_folders.id` SET NULL; `data_json` TEXT NN def `'{"nodes":[],"edges":[]}'`; `created_at` INT NN; `updated_at` INT NN | `idx_note_canvases_folder (folder_id)` |
| **`feynman_checks`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `note_id` TEXT; `unit_index` INT; `unit_label` TEXT NN def `''`; `score` INT NN; `verdict` TEXT NN def `''`; `feedback_markdown` TEXT NN def `''`; `created_at` INT NN | `idx_feynman_doc (document_id)` |
| **`custom_shape_packs`** | `id` TEXT PK; `name` TEXT NN; `group_name` TEXT NN def `'custom'`; `shape_count` INT NN def 0; `pack_json` TEXT NN; `created_at` INT NN; `updated_at` INT NN | `idx_custom_shape_packs_updated (updated_at)` |

#### C. Nhóm Học Tập (`src/db/schema/study.ts` — 5 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`flashcards`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `highlight_id` TEXT; `front` TEXT NN; `back` TEXT NN; `card_type` TEXT NN def `'qa'` (`qa\|cloze\|image_occlusion`); `occlusion_json` TEXT; `unit_index` INT NN def 1; `unit_label` TEXT NN def `''`; `stability` REAL NN def 0; `difficulty` REAL NN def 0; `scheduled_days` INT NN def 0; `reps` INT NN def 0; `lapses` INT NN def 0; `learning_steps` INT NN def 0; `state` INT NN def 0 (`0=New,1=Learning,2=Review,3=Relearning`); `due_at` INT NN; `last_review_at` INT; `sibling_group_id` TEXT; `buried_until` INT; `is_suspended` INT NN def 0; `is_leech` INT NN def 0; `source_quiz_attempt_id` TEXT; `created_at` INT NN | `idx_flashcards_doc`, `idx_flashcards_due`, `idx_flashcards_doc_due (document_id, due_at)`, `idx_flashcards_sibling` |
| **`flashcard_reviews`** | `id` TEXT PK; `flashcard_id` TEXT NN FK→`flashcards.id` CASCADE; `document_id` TEXT NN FK→`documents.id` CASCADE; `rating` TEXT NN (`again\|hard\|good\|easy`); `state_before` INT NN; `state_after` INT NN; `stability_after` REAL NN; `difficulty_after` REAL NN; `scheduled_days` INT NN; `hint_used` INT NN def 0; `recall_score` REAL; `reviewed_at` INT NN; `previous_state_json` TEXT | `idx_flashcard_reviews_card (flashcard_id, reviewed_at)`, `idx_flashcard_reviews_doc (document_id, reviewed_at)` |
| **`quizzes`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `title` TEXT NN; `scope_label` TEXT NN def `''`; `questions_json` TEXT NN; `created_at` INT NN | `idx_quizzes_doc (document_id)` |
| **`quiz_attempts`** | `id` TEXT PK; `quiz_id` TEXT NN FK→`quizzes.id` CASCADE; `answers_json` TEXT NN; `results_json` TEXT NN; `score` REAL NN; `max_score` REAL NN; `created_at` INT NN | `idx_quiz_attempts_quiz`, `idx_quiz_attempts_quiz_created (quiz_id, created_at)` |
| **`summaries`** | `id` TEXT PK; `document_id` TEXT NN FK→`documents.id` CASCADE; `scope_key` TEXT NN; `scope_label` TEXT NN; `format` TEXT NN def `'overview'` (`overview\|study_guide\|glossary\|cheatsheet`); `summary_markdown` TEXT NN def `''`; `mermaid_code` TEXT NN def `''`; `created_at` INT NN; `updated_at` INT NN | `idx_summaries_doc (document_id)` |

#### D. Nhóm AI Chat, Extensions, MCP, Skills & Artifacts (`src/db/schema/chat.ts` — 14 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`chat_projects`** | `id` TEXT PK; `name` TEXT NN; `description` TEXT NN def `''`; `icon` TEXT NN def `'folder'`; `color` TEXT NN def `''`; `system_prompt` TEXT NN def `''`; `pinned_refs_json` TEXT NN def `'[]'`; `default_provider_id` TEXT; `created_at` INT NN; `updated_at` INT NN | `idx_chat_projects_updated (updated_at)` |
| **`chat_assistants`** | `id` TEXT PK; `name` TEXT NN; `description` TEXT NN def `''`; `icon` TEXT NN def `'sparkles'`; `system_prompt` TEXT NN def `''`; `default_provider_id` TEXT; `default_runtime_json` TEXT NN def `'{}'`; `starter_prompts_json` TEXT NN def `'[]'`; `created_at` INT NN; `updated_at` INT NN | `idx_chat_assistants_updated (updated_at)` |
| **`chat_sessions`** | `id` TEXT PK; `document_id` TEXT FK→`documents.id` CASCADE; `kind` TEXT NN def `'document'` (`document\|standalone`); `project_id` TEXT FK→`chat_projects.id` SET NULL; `assistant_id` TEXT; `provider_id` TEXT; `is_pinned` INT NN def 0; `title` TEXT NN; `mode` TEXT NN def `'standard'`; `custom_system_prompt` TEXT NN def `''`; `settings_json` TEXT NN def `'{}'`; `rolling_summary` TEXT NN def `''`; `summary_through_message_id` TEXT; `created_at` INT NN; `updated_at` INT NN | `idx_chat_sessions_doc`, `idx_chat_sessions_kind_updated (kind, updated_at)`, `idx_chat_sessions_project` |
| **`chat_messages`** | `id` TEXT PK; `session_id` TEXT NN FK→`chat_sessions.id` CASCADE; `role` TEXT NN (`user\|assistant`); `content` TEXT NN; `context_snippet` TEXT; `image_data_url` TEXT; `citations_json` TEXT NN def `'[]'`; `parts_json` TEXT NN def `'[]'`; `meta_json` TEXT NN def `'{}'`; `attachments_json` TEXT NN def `'[]'`; `parent_message_id` TEXT; `branch_index` INT NN def 0; `is_active_branch` INT NN def 1; `created_at` INT NN | `idx_chat_messages_session`, `idx_chat_messages_session_created (session_id, created_at)`, `idx_chat_messages_parent (session_id, parent_message_id)` |
| **`chat_workspace_files`** | `id` TEXT PK; `session_id` TEXT FK→`chat_sessions.id` CASCADE; `project_id` TEXT FK→`chat_projects.id` CASCADE; `relative_path` TEXT NN; `original_name` TEXT NN; `stored_file_name` TEXT NN; `media_type` TEXT NN; `kind` TEXT NN; `size` INT NN def 0; `metadata_json` TEXT NN def `'{}'`; `created_at` INT NN | `idx_chat_workspace_files_session`, `idx_chat_workspace_files_project`, `idx_chat_workspace_files_session_path`, `idx_chat_workspace_files_project_path` |
| **`chat_skills`** | `id` TEXT PK; `slug` TEXT NN; `name` TEXT NN; `description` TEXT NN def `''`; `icon` TEXT NN def `'sparkles'`; `category` TEXT NN def `'general'`; `instructions_markdown` TEXT NN def `''`; `references_json` TEXT NN def `'[]'`; `triggers_json` TEXT NN def `'{}'`; `bound_tool_ids_json` TEXT NN def `'[]'`; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `tool_presets_json` TEXT NN def `'{}'`; `is_built_in` INT NN def 0; `is_customized` INT NN def 0; `enabled` INT NN def 1; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `created_at` INT NN; `updated_at` INT NN | `idx_chat_skills_slug`, `idx_chat_skills_scope_project (scope, project_id)` |
| **`chat_mcp_servers`** | `id` TEXT PK; `name` TEXT NN; `slug` TEXT NN; `transport` TEXT NN def `'http'` (`http\|sse\|stdio`); `url` TEXT NN def `''`; `headers_encrypted` TEXT NN def `''`; `command` TEXT NN def `''`; `args_json` TEXT NN def `'[]'`; `env_encrypted` TEXT NN def `''`; `enabled` INT NN def 1; `allowed_tools_json` TEXT NN def `'[]'`; `created_at` INT NN; `updated_at` INT NN | `idx_chat_mcp_servers_slug`, `idx_chat_mcp_servers_enabled` |
| **`chat_run_checkpoints`** | `id` TEXT PK; `session_id` TEXT NN FK→`chat_sessions.id` CASCADE; `surface` TEXT NN def `'reader'`; `assistant_message_id` TEXT NN; `status` TEXT NN def `'running'` (`running\|paused_for_approval\|completed\|failed\|aborted`); `step_index` INT NN def 0; `pending_approval_json` TEXT NN def `'null'`; `checkpoint_payload_json` TEXT NN def `'{}'`; `context_budget_json` TEXT NN def `'{}'`; `created_at` INT NN; `updated_at` INT NN | `idx_chat_run_checkpoints_session (session_id, updated_at)`, `idx_chat_run_checkpoints_status` |
| **`chat_plugins`** | `id` TEXT PK; `schema_version` INT NN def 1; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `source` TEXT NN def `'db'`; `source_path` TEXT; `manifest_json` TEXT NN; `enabled` INT NN def 0; `updated_at` INT NN | PK |
| **`chat_custom_tools`** | `id` TEXT PK; `description` TEXT NN def `''`; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `created_at` INT NN; `updated_at` INT NN; `slug` TEXT NN; `name` TEXT NN; `plugin_id` TEXT FK→`chat_plugins.id` CASCADE; `enabled` INT NN def 0; `kind` TEXT NN; `input_schema_json` TEXT NN; `config_json` TEXT NN; `security_tier` TEXT NN; `confirm_on_execute` INT NN def 1 | PK |
| **`chat_custom_commands`** | `id` TEXT PK; `description` TEXT NN def `''`; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `created_at` INT NN; `updated_at` INT NN; `slug` TEXT NN; `name` TEXT NN; `plugin_id` TEXT FK→`chat_plugins.id` CASCADE; `enabled` INT NN def 0; `args_schema_json` TEXT NN; `mode` TEXT NN; `prompt_template` TEXT NN; `steps_json` TEXT NN; `skill_slug` TEXT; `runtime_overrides_json` TEXT NN; `surfaces_json` TEXT NN | PK |
| **`chat_hooks`** | `id` TEXT PK; `description` TEXT NN def `''`; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `created_at` INT NN; `updated_at` INT NN; `slug` TEXT NN; `name` TEXT NN; `plugin_id` TEXT FK→`chat_plugins.id` CASCADE; `enabled` INT NN def 0; `event` TEXT NN; `matcher_json` TEXT NN; `action_kind` TEXT NN; `config_json` TEXT NN; `priority` INT NN def 0 | PK |
| **`chat_extension_secrets`** | `id` TEXT PK (tuple JSON `[scope,projectId,assistantId,key]`); `description` TEXT NN def `''`; `scope` TEXT NN def `'global'`; `project_id` TEXT FK→`chat_projects.id` CASCADE; `assistant_id` TEXT FK→`chat_assistants.id` CASCADE; `created_at` INT NN; `updated_at` INT NN; `key` TEXT NN; `value_encrypted` TEXT NN (AES-256-GCM); `allowed_domains_json` TEXT NN | PK |
| **`chat_artifact_revisions`** | `id` TEXT PK; `session_id` TEXT NN FK→`chat_sessions.id` CASCADE; `artifact_key` TEXT NN; `version` INT NN def 1; `source` TEXT NN def `'user'` (`ai\|user`); `kind` TEXT NN; `code_lang` TEXT NN def `'text'`; `title` TEXT NN; `content` TEXT NN; `metadata_json` TEXT NN def `'{}'`; `created_at` INT NN | `idx_chat_artifact_revisions_session (session_id, created_at)`, `idx_chat_artifact_revisions_key (session_id, artifact_key, version)` |

#### E. Nhóm Cài Đặt, AI Providers & Chẩn Đoán (`src/db/schema/settings.ts` — 5 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`ai_providers`** | `id` TEXT PK; `provider_key` TEXT NN def `''`; `name` TEXT NN; `provider_type` TEXT NN (`openai-compatible\|openai\|google\|anthropic`); `base_url` TEXT NN def `''`; `api_key_encrypted` TEXT NN def `''`; `api_key_masked` TEXT NN def `''`; `model` TEXT NN; `embedding_model` TEXT NN def `''`; `temperature` REAL NN def 0.4; `max_tokens` INT NN def 2048; `is_default_chat` INT NN def 0; `is_default_fast` INT NN def 0; `is_default_embedding` INT NN def 0; `is_default_vision` INT NN def 0; `options_json` TEXT NN def `'{}'`; `models_json` TEXT NN def `'[]'`; `created_at` INT NN; `updated_at` INT NN | PK |
| **`app_settings`** | `key` TEXT PK; `value` TEXT NN; `updated_at` INT NN | PK |
| **`settings_profiles`** | `id` TEXT PK; `name` TEXT NN; `description` TEXT NN def `''`; `icon` TEXT NN def `'sliders'`; `settings_json` TEXT NN def `'{}'`; `is_builtin` INT NN def 0; `is_active` INT NN def 0; `created_at` INT NN; `updated_at` INT NN | PK |
| **`settings_overrides`** | `id` TEXT PK; `scope` TEXT NN (`course\|document`); `scope_id` TEXT NN; `key` TEXT NN; `value` TEXT NN; `updated_at` INT NN | `UNIQUE settings_overrides_scope_key_idx (scope, scope_id, key)`, `settings_overrides_scope_id_idx (scope, scope_id)` |
| **`ai_request_logs`** | `id` TEXT PK; `task` TEXT NN; `provider_id` TEXT NN def `''`; `provider_name` TEXT NN def `''`; `model` TEXT NN def `''`; `status` TEXT NN (`ok\|error\|fallback\|aborted`); `latency_ms` INT NN def 0; `input_tokens` INT NN def 0; `output_tokens` INT NN def 0; `estimated_cost_usd` REAL; `error_message` TEXT NN def `''`; `prompt_preview` TEXT NN def `''`; `response_preview` TEXT NN def `''`; `scope` TEXT NN def `''`; `scope_id` TEXT NN def `''`; `created_at` INT NN | `ai_request_logs_created_at_idx (created_at)`, `ai_request_logs_task_idx (task)` |

#### F. Nhóm Khóa Học & Course Studio (`src/db/schema/courses.ts` — 6 bảng)

| Bảng | Cột (Tên · Kiểu SQL · Ràng buộc / Mặc định) | Indexes |
|---|---|---|
| **`courses`** | `id` TEXT PK; `title` TEXT NN; `description` TEXT NN def `''`; `color` TEXT NN def `'#2563eb'`; `exam_date` TEXT; `notebook_config_json` TEXT; `study_plan_json` TEXT; `knowledge_graph_json` TEXT; `overview_json` TEXT; `overview_updated_at` INT; `created_at` INT NN; `updated_at` INT NN | `idx_courses_updated (updated_at)` |
| **`course_documents`** | `id` TEXT PK; `course_id` TEXT NN FK→`courses.id` CASCADE; `document_id` TEXT NN FK→`documents.id` CASCADE; `sort_order` INT NN def 0; `role` TEXT NN def `'core'`; `group_name` TEXT NN def `''`; `notes` TEXT NN def `''`; `guide_json` TEXT; `guide_updated_at` INT; `added_at` INT NN | `idx_course_docs_course`, `idx_course_docs_doc`, `UNIQUE uq_course_document (course_id, document_id)` |
| **`course_exam_sessions`** | `id` TEXT PK; `course_id` TEXT NN FK→`courses.id` CASCADE; `exam_json` TEXT NN; `answers_json` TEXT; `created_at` INT NN; `submitted_at` INT | `idx_course_exams_created (course_id, created_at)` |
| **`course_chat_sessions`** | `id` TEXT PK; `course_id` TEXT NN FK→`courses.id` CASCADE; `title` TEXT NN; `mode` TEXT NN def `'standard'`; `selected_doc_ids_json` TEXT; `created_at` INT NN; `updated_at` INT NN | `idx_course_chat_sessions_course (course_id, updated_at)` |
| **`course_chat_messages`** | `id` TEXT PK; `session_id` TEXT NN FK→`course_chat_sessions.id` CASCADE; `role` TEXT NN (`user\|assistant`); `content` TEXT NN; `citations_json` TEXT NN def `'[]'`; `followups_json` TEXT NN def `'[]'`; `created_at` INT NN | `idx_course_chat_messages_session (session_id, created_at)` |
| **`course_studio_items`** | `id` TEXT PK; `course_id` TEXT NN FK→`courses.id` CASCADE; `kind` TEXT NN; `title` TEXT NN; `content_markdown` TEXT NN def `''`; `payload_json` TEXT NN def `'{}'`; `source_doc_ids_json` TEXT NN def `'[]'`; `citations_json` TEXT NN def `'[]'`; `audio_file_path` TEXT; `audio_mime_type` TEXT; `is_pinned` INT NN def 0; `exported_note_id` TEXT; `converted_document_id` TEXT; `created_at` INT NN; `updated_at` INT NN | `idx_course_studio_course (course_id, updated_at)`, `idx_course_studio_kind (course_id, kind)` |

### 5.5 Các Bảng Ảo (FTS5, `sqlite-vec`) & Bảng Nội Bộ

1. **`document_chunks_fts`** (`FTS5`): `USING fts5(heading, content, content='document_chunks', content_rowid='id', tokenize='unicode61 remove_diacritics 2')`, đồng bộ tự động qua 3 trigger `document_chunks_ai`, `document_chunks_ad`, `document_chunks_au`.
2. **`notes_fts`** (`FTS5`): `USING fts5(title, content, tags_json, aliases_json, content='notes', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2')`, đồng bộ tự động qua `notes_ai`, `notes_ad`, `notes_au`.
3. **`vec_document_chunks`** (`sqlite-vec`, tạo lười trong `src/db/vec.ts`):
   `CREATE VIRTUAL TABLE vec_document_chunks USING vec0(chunk_id integer primary key, document_id text partition key, embedding float[<dim>] distance_metric=cosine)`.
   Tương thích chiều/model được lưu tại `app_settings` (`vec_embedding_dim`, `vec_embedding_model`); tự drop & rebuild khi đổi model/dim và tự backfill từ BLOB cũ. Tắt bằng `PAGEWISE_DISABLE_SQLITE_VEC=1`.
4. **`__drizzle_migrations`**: Bảng nội bộ theo dõi lịch sử migration của Drizzle ORM.

---

## 6. Đặc Tả API Reference Đầy Đủ (133 Endpoints)

### 6.1 Quy Ước API Chung

- **Vỏ bọc chuẩn**: Mọi route đều dùng `withApiHandler` → trả header `Cache-Control: private, no-store, no-transform`, lỗi JSON chuẩn `{ "error": "...", "code"?: "..." }` được bản địa hóa theo `Accept-Language`.
- **Giới hạn & Kiểm soát**: Middleware giới hạn body tối đa **64 MB** (`MAX_REQUEST_BODY_BYTES`), yêu cầu `application/json` hoặc `multipart/form-data` cho mutation (trừ `DELETE` rỗng), kiểm tra `Origin` & `Sec-Fetch-Site` chống CSRF (ngoại trừ `/api/clipper` dùng CORS allowlist + token).
- **Streaming**: Chat sử dụng dòng sự kiện **NDJSON** (`consumeChatEventStream`) hoặc text stream (`toTextStreamResponse()` cho Quick AI); file/audio hỗ trợ HTTP `Range` (`206 Partial Content` / `416`).

### 6.2 Danh Mục Toàn Bộ 133 API Route Handlers (`src/app/api/**/route.ts`)

#### Nhóm 1: Health, Dashboard, Learning, Search, Export & Clipper (7 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/health` | `GET` | `getSqlite()` | — | `200 { ok: true }` hoặc `503 { ok: false }` |
| `/api/dashboard` | `GET` | `getDashboardSummary` | — | `200` DashboardSummary (streak, 84d, KPI, weak spots, recent) |
| `/api/learning/mastery` | `GET` | `computeDocumentMastery` | `?documentId` | `200 { mastery }` |
| `/api/reading-logs` | `POST` | Drizzle `readingLogs` | `{ documentId, deltaSeconds (1..300), unitsRead? }` | `200 { ok: true }` |
| `/api/search` | `POST` | `hybridRetrieve`, `searchDocumentExact` | `{ documentId, query, limit?, mode?: "smart"\|"exact" }` | `200` exact matches hoặc `{ results }` |
| `/api/export` | `GET` | `exportFlashcardsToAnkiApkg/Tsv`, `exportStudyNotesToMarkdown` | `?format=markdown\|anki\|apkg&documentId?&noteId?&include?&frontmatter?` | `200` Binary/Text attachment |
| `/api/clipper` | `OPTIONS`, `POST` | `ingestDocument`, `fetchYouTubeTranscript`, `createNote` | Header `X-PageWise-Clipper-Token`; `{ mode?, url?, title?, html? (<=8MB), selectedText?, noteComment?, folder?, tags? }` | `204` / `201 { ok, mode, id, openPath }` |

#### Nhóm 2: Documents, Media, Ingestion, OCR, Embeddings & TOC (12 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/documents` | `GET`, `POST` | Drizzle, `getCardCounts`, `ingestDocument` | `POST`: multipart `file` (<=100MB), `folder?`, `tags?` | `GET`: `{ documents, stats }`; `POST`: `201` ingestion result |
| `/api/documents/[id]` | `GET`, `PATCH`, `DELETE` | Drizzle, `deleteVecChunksForDocument`, `fs` | `PATCH`: `{ title?, author?, duration?, currentUnit?, readingProgress?, folder?, tags? }` | `GET`: `{ document }`; `PATCH/DELETE`: `{ ok: true }` |
| `/api/documents/[id]/embeddings` | `GET`, `POST` | `getDocumentEmbeddingStats`, `reindexDocumentEmbeddings` | `POST`: `{ missingOnly? }` | `200` stats / reindex result |
| `/api/documents/[id]/extract` | `POST` | `extractDocument` (`multimodal-enrich`) | `{ text? }` | `200` extraction result |
| `/api/documents/[id]/file` | `GET` | `resolveUploadFilePath`, stream | Header `Range?` | `200`/`206` binary (`nosniff`, non-PDF/media dùng `attachment` + `CSP: sandbox`) |
| `/api/documents/[id]/media/[...path]` | `GET` | `resolveSafeDocumentMediaPath` | Path segments | `200` binary image (`max-age=86400`, anti-traversal) |
| `/api/documents/[id]/ocr` | `POST` | `ocrPdfPageWithVision` | `{ unitIndex, unitLabel?, imageDataUrl, providerId?, locale? }` | `200` OCR result |
| `/api/documents/[id]/related` | `GET` | `findRelatedConceptsAcrossDocs` | `?q?&limit?` | `200 { related }` |
| `/api/documents/[id]/toc` | `POST`, `PUT` | `redetectDocumentToc`, `updateDocumentToc` | `POST`: `{ mode: "algorithm"\|"ai", locale? }`; `PUT`: `{ toc[] }` | `200` updated TOC |
| `/api/documents/import-media` | `POST` | `importMedia` | `{ youtubeUrl?, title?, transcriptText?, windowSeconds?, videoMode?, captionLanguage?, folder?, tags? }` | `201` imported media doc |
| `/api/documents/import-url` | `POST` | `importLibraryUrl` | `{ url, renderMode?: "auto"\|"javascript"\|"static", folder?, tags?, pastedText?, videoMode?, captionLanguage? }` | `201` imported doc |
| `/api/documents/video-transcription` | `POST` | `runSpeechStep` (`maxDuration=180`) | Discriminated `action: "begin"\|"clip"\|"finish"` | `200` transcription step payload |

#### Nhóm 3: Bookmarks, Highlights, Flashcards, Quizzes & Summaries (10 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/bookmarks` | `GET`, `POST` | `bookmarks/server` | `GET`: `?documentId`; `POST`: `{ documentId, unitIndex, unitLabel?, title?, note? }` | `200 { bookmarks }` / `201 { bookmark }` |
| `/api/bookmarks/[id]` | `PATCH`, `DELETE` | `bookmarks/server` | `PATCH`: `{ title?, note? }` | `200 { bookmark }` / `{ ok: true }` |
| `/api/highlights` | `GET`, `POST` | Drizzle `highlights` | `GET`: `?documentId`; `POST`: `{ documentId, color?, selectedText, note?, unitIndex?, locatorJson? }` | `200 { highlights }` / `201 { highlight }` |
| `/api/highlights/[id]` | `PATCH`, `DELETE` | Drizzle `highlights` | `PATCH`: `{ color?, note? }` | `200 { ok, highlight }` / `{ ok: true }` |
| `/api/flashcards` | `GET`, `POST` | `flashcards/server` | `GET`: `?documentId?&dueOnly?&extraNew?&extraReview?&ignoreDailyCaps?`; `POST`: `action` (`unbury-all`\|`create-occlusion`\|`batch-create`\|`ai-generate`\|single) | `200` queue+stats / `201` created card(s) |
| `/api/flashcards/[id]` | `PATCH`, `DELETE` | `updateOrReviewFlashcard`, `deleteFlashcard` | `PATCH`: `{ action?: "undo_review"\|"unbury", front?, back?, rating?, isSuspended?, isLeech?, hintUsed?, recallScore?, reviewId?, buriedSiblingIds?, previousIsLeech? }` | `200` updated card / FSRS state |
| `/api/flashcards/assist` | `POST` | `flashcardAssist` task + `generateStructuredJson` | `{ action: "hint"\|"grade_recall"\|"rewrite_leech"\|"distill_mistake", front, back, cardType?, userAnswer?, hintUsed?, locale? }` | `200` structured AI assist |
| `/api/quizzes` | `GET`, `POST` | `listQuizzes`, `generateQuiz` | `GET`: `?documentId`; `POST`: `{ documentId, startUnit?, endUnit?, remedial?, wholeBook?, scope?, bloomLevel?, count?, quizType?, locale? }` | `200 { quizzes }` / `201 { quiz }` |
| `/api/quizzes/grade` | `POST` | `gradeQuizAttempt` | `{ quizId, retryAttemptId?, answers, locale? }` | `200 { attempt }` |
| `/api/summaries` | `GET`, `POST` | `listSummaries`, `generateSummary`, `repairSummaryMermaid` | `GET`: `?documentId`; `POST`: `action:"repair_mermaid"` hoặc `{ documentId, scope?, format?, unitIndex?, forceRegenerate?, locale? }` | `200 { summaries }` / `{ summary }` |

#### Nhóm 4: Reader AI (`/api/ai/*` — 7 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/ai/chat` | `GET`, `POST`, `DELETE` | `chat/server` (turn lock + background runs) | `GET`: `?runId`; `POST`: `chatRequestSchema`; `DELETE`: `?sessionId` | `GET/POST`: NDJSON/text stream; `DELETE`: `{ ok }` |
| `/api/ai/chat/attachments` | `POST` | `saveChatAttachmentBuffer` | Multipart `file` (<=15MB) | `201 { attachment }` |
| `/api/ai/chat/attachments/[fileName]` | `GET` | `resolveChatAttachmentFile` | Path param | `200` inline binary (immutable) |
| `/api/ai/followups` | `POST` | `chatFollowups` task | `{ documentId, userMessage, assistantMessage, tutorMode?, locale?, providerId? }` | `200 { suggestions }` (<=3) |
| `/api/ai/quick` | `POST` | `quickAi` task (`streamText` / JSON) | `{ documentId, action: explain\|summarize\|translate\|ask\|flashcard, selectedText, question?, history?, unitIndex?, locale? }` | `{ cards }` JSON hoặc `text/plain` stream |
| `/api/ai/sessions` | `GET`, `POST`, `PATCH`, `DELETE` | Drizzle + `chat/server` | `GET`: `?sessionId` hoặc `?documentId`; `POST/PATCH`: session/branch fields; `DELETE`: `?sessionId` | `200`/`201` sessions/messages/activeRuns |
| `/api/ai/vision` | `POST` | `runVisionAnalysis` | `{ documentId, unitIndex?, action?, imageDataUrl, customPrompt?, providerId?, locale? }` | `200` vision analysis |

#### Nhóm 5: Chat Artifacts (`/api/chat/artifacts/*` — 3 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/chat/artifacts/export` | `POST` | `buildExportedArtifactBinary` | `{ format: xlsx\|docx\|pptx\|pdf\|ics\|csv, title, fileName?, content }` | `200` binary attachment download |
| `/api/chat/artifacts/inspect` | `GET` | `inspectStoredArtifactFile` | `?source=generated\|workspace\|attachment&ref&name?` | `200 { artifact }` |
| `/api/chat/artifacts/revisions` | `GET`, `POST`, `DELETE` | `artifacts/server` | `GET`: `?sessionId&artifactKey?`; `POST`: revision payload; `DELETE`: `?id` | `200 { revisions }` / `201 { revision }` |

#### Nhóm 6: Chat Extensions Studio (`/api/chat/extensions/*` — 10 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/chat/extensions` | `GET`, `POST`, `PATCH` | `studioData`, `saveItem`, `savePreferences` | `POST`: `{ key, spec, enabled? }`; `PATCH`: preferences | `200` studio state / saved item |
| `/api/chat/extensions/approve` | `POST` | `actionApprovalRegistry("extension_action")` | `approvalInput` | `200` approval execution result |
| `/api/chat/extensions/commands` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("commands")` | CRUD custom commands (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/hooks` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("hooks")` | CRUD lifecycle hooks (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/plugins` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("plugins")` | CRUD plugin bundles (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/secrets` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("secrets")` | CRUD encrypted secrets (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/skills` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("skills")` | CRUD extension skills (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/tools` | `GET`, `POST`, `PATCH`, `DELETE` | `extensionRoutes("tools")` | CRUD custom tools (`DELETE ?id`) | `200`/`201` |
| `/api/chat/extensions/sync` | `POST` | `importPlugins`, `exportPlugins` | `{ direction: "import"\|"export" }` | `200` sync summary |
| `/api/chat/extensions/tools/test` | `POST` | `testDraft`, `executeTool` | `{ draft, sampleArgs, live? }` | `200 { ok, output, logs, validationErrors, durationMs }` |

#### Nhóm 7: Standalone Chat, Projects, Assistants, Runs, Actions, MCP, Plugins, Skills & Workspace Files (`/api/chat/*` — 22 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/chat/stream` | `GET`, `POST`, `DELETE` | `standalone-chat/server` | `GET`: `?runId` \| `?sessionId` \| all; `POST`: `standaloneStreamRequestSchema`; `DELETE`: `?sessionId` | Stream / `{ activeRuns }` / `{ runningSessionIds }` / `{ stoppedCount }` |
| `/api/chat/sessions` | `GET`, `POST`, `PATCH`, `DELETE` | `standalone-chat/server` | `GET`: `?sessionId` \| `?scope&projectId&search`; `POST/PATCH/DELETE` | `200`/`201` session(s) & messages |
| `/api/chat/sessions/compact` | `POST` | `compactConversationHistory` | `{ sessionId, locale?, providerId? }` | `200 { ok, didCompact, summary, retainedMessages? }` |
| `/api/chat/compare/prepare` | `POST` | `prepareStandaloneCompareTurn` | `{ sessionId, message, attachments?, imageDataUrl?, locale? }` | `201` compare turn (`compareGroupId`, `userMessageId`) |
| `/api/chat/data` | `GET`, `DELETE` | `standalone-chat/server` | `GET`: `?includeMessages=1`; `DELETE`: `?scope=unpinned\|all` | `200` stats / full export / bulk delete |
| `/api/chat/assistants` | `GET`, `POST`, `PATCH`, `DELETE` | `standalone-chat/server` | `GET`: `?locale`; CRUD assistants (`DELETE ?id`) | `200`/`201 { assistant(s) }` |
| `/api/chat/projects` | `GET`, `POST`, `PATCH`, `DELETE` | `standalone-chat/server` | CRUD chat projects (`DELETE ?id`) | `200`/`201 { project(s) }` |
| `/api/chat/runs/[runId]/resume` | `GET`, `POST` | `getRunCheckpoint`, `resolveRunApprovalDecision` | `POST`: `{ decision: approve\|reject\|approve_always, approvalId?, reason? }` | `200 { ok, checkpoint, policy }` (`409` if resolved) |
| `/api/chat/action-cards` | `POST` | `markActionCardSaved` | `{ messageId, cardId, action?: "save"\|"dismiss" }` | `200` updated card |
| `/api/chat/note-actions` | `POST` | `approveNoteAction` | `{ messageId, cardId, locale?, edits? }` | `200 { target }` |
| `/api/chat/saved-note` | `POST` | `recordSavedNote` | `{ messageId, noteId }` | `200` result |
| `/api/chat/workspace-actions` | `POST` | `approveWorkspaceAction` | `{ messageId, cardId, locale? }` | `200 { result }` |
| `/api/chat/workspace-refs` | `GET` | `searchWorkspaceRefs` | `?q?` | `200 { refs }` |
| `/api/chat/workspace-files` | `GET`, `POST`, `PATCH`, `DELETE` | `chat/server` | `GET`: `?sessionId\|projectId`; `POST`: multipart files; `PATCH`: pin to project; `DELETE`: `?id` | `200 { files }` / `{ file }` |
| `/api/chat/workspace-files/[id]` | `GET` | `resolveWorkspaceStoredFile` | Path `id` | `200` binary (`inline` cho ảnh/PDF/audio, else `attachment`) |
| `/api/chat/generated-files/[fileName]` | `GET` | `resolveGeneratedFile` | `?downloadName?` | `200` binary attachment |
| `/api/chat/mcp-servers` | `GET`, `POST`, `PATCH`, `DELETE` | `chat/server` | CRUD MCP servers (`http\|sse\|stdio`), encrypted headers/env | `200`/`201 { server(s), localStdioAllowed }` |
| `/api/chat/mcp-servers/test` | `POST` | `testMcpServerConnection` | `{ id }` | `200` connection test & discovered tools |
| `/api/chat/plugins` | `GET`, `POST`, `PATCH`, `DELETE` | `chat/server` + `chat-extensions/server` | `GET`: `?surface` → `{ commands }` else `{ plugins }`; CRUD manifest JSON | `200`/`201` |
| `/api/chat/skills` | `GET`, `POST`, `PATCH`, `DELETE` | `chat/server` | `GET`: `?projectId?&includeDisabled?`; `POST`: `create\|duplicate\|reset`; `PATCH/DELETE` | `200`/`201 { skill(s) }` |
| `/api/chat/skills/import` | `POST` | `importSkillFromZip`, `parseSkillMarkdown` | Multipart `.md`/`.zip` hoặc JSON `{ markdown, name? }` | `201 { skill }` |
| `/api/chat/skills/[id]/export` | `GET` | `exportSkillToZip`, `serializeSkillMarkdown` | `?format=zip\|md` | `200` `.zip` hoặc `.SKILL.md` attachment |

#### Nhóm 8: Courses & Course Studio (`/api/courses/*` — 25 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/courses` | `GET`, `POST` | `listCourses`, `createCourse` | `POST`: `{ title, description?, color?, examDate? }` | `200 { courses }` / `201 { course }` |
| `/api/courses/[id]` | `GET`, `PATCH`, `DELETE` | `getCourseDetail`, `updateCourse`, `deleteCourse` | `PATCH`: `{ title?, description?, color?, examDate?, notebookConfig? }` | `200 { course }` |
| `/api/courses/[id]/documents` | `PUT` | `setCourseDocuments` | `{ documents: [{ documentId, role?, groupName?, notes?, sortOrder? }] }` | `200 { course }` |
| `/api/courses/[id]/sources/attach` | `POST` | `attachOrIngestCourseSource` | `{ type: "document", documentId, role? }` \| `{ type: "text", title, content, role? }` | `201` attach result |
| `/api/courses/[id]/sources/[docId]/guide` | `GET`, `POST` | `getSourcePassagePreview`, `generateSourceGuide` | `GET`: `?unit?&q?`; `POST`: `{ force?, providerId?, locale? }` | `200 { preview }` / `{ guide }` |
| `/api/courses/[id]/overview` | `POST` | `generateCourseOverview` | `{ documentIds?, force?, providerId?, locale? }` | `200 { overview }` |
| `/api/courses/[id]/chat` | `POST` | `streamCourseChatReply` | `courseChatRequestSchema` | Stream chat response |
| `/api/courses/[id]/sessions` | `GET`, `POST` | `listCourseChatSessions`, `createCourseChatSession` | `POST`: `{ title?, mode?, selectedDocIds? }` | `200 { sessions }` / `201 { session }` |
| `/api/courses/[id]/sessions/[sessionId]` | `GET`, `PATCH`, `DELETE` | `courses/server` | `PATCH`: `{ title?, mode?, selectedDocIds? }` | `200 { session }` |
| `/api/courses/[id]/deep-research` | `POST` | `researchStream` | `courseChatRequestSchema` + `{ web?, save? }` | Streaming research report |
| `/api/courses/[id]/discover` | `POST` | `runDiscovery` | `{ action: "search", query, channel? }` \| `{ action: "import", urls }` | `200` discovery results |
| `/api/courses/[id]/exam` | `POST` | `generateCourseExam` | `{ unitRange?, count?, quizType?, bloomLevel?, focusWeakSpots?, documentIds?, locale? }` | `200 { exam }` |
| `/api/courses/[id]/exam/sessions` | `GET`, `POST`, `PUT` | `listExamSessions`, `startExamSession`, `submitExamSession` | `POST`: `courseExamRequestSchema`; `PUT`: `{ id, answers }` | `200`/`201 { session(s) }` |
| `/api/courses/[id]/flashcards/generate` | `POST` | `previewCourseFlashcards`, `commitCourseFlashcards` | `{ action: "preview", ... }` \| `{ action: "commit", cards[] }` | `200 { cards }` / `201` |
| `/api/courses/[id]/knowledge-graph` | `GET`, `POST` | `readGraph`, `generateGraph` | `POST`: `{ locale?, force? }` | `200 { graph }` |
| `/api/courses/[id]/study-plan` | `GET`, `POST`, `PATCH` | `readStudyPlan`, `generateStudyPlan`, `updateStep` | `POST`: `{ locale?, weights? }`; `PATCH`: `{ id, status }` | `200 { plan }` |
| `/api/courses/[id]/studio` | `GET`, `POST` | `listCourseStudioItems`, `createCourseStudioNote` | `POST`: `{ title, contentMarkdown?, sourceDocIds?, citations? }` | `200 { items }` / `201 { item }` |
| `/api/courses/[id]/studio/generate` | `POST` | `studioGeneratorRegistry` | `{ kind, count?, documentIds?, customInstructions?, providerId?, locale? }` | `201 { item }` |
| `/api/courses/[id]/studio/audio` | `POST` | `generateCourseAudioOverview` | `{ length?: short\|medium\|deep, focusPrompt?, documentIds?, providerId?, locale? }` | `201 { item }` |
| `/api/courses/[id]/studio/[itemId]` | `GET`, `PATCH`, `DELETE` | `courses/server` | `PATCH`: `{ artifactCode?, title?, contentMarkdown?, isPinned? }` | `200 { item }` |
| `/api/courses/[id]/studio/[itemId]/audio` | `GET` | `resolveCourseAudioFile` | `?download=1?`, `Range?` | `200`/`206` audio stream |
| `/api/courses/[id]/studio/[itemId]/audio/ask` | `POST` | `askHosts` | `{ question, turn }` | `200` host reply JSON |
| `/api/courses/[id]/studio/[itemId]/convert-source` | `POST` | `convertStudioItemToSource` | — | `201` source doc |
| `/api/courses/[id]/studio/[itemId]/export-note` | `POST` | `exportStudioItemToVaultNotes` | — | `201` exported Vault note |
| `/api/courses/[id]/studio/[itemId]/narrate` | `POST` | `narrateSlide` | `{ index }` | `200` audio buffer hoặc `204` |

#### Nhóm 9: Notes, Vault, Canvases & Shape Packs (`/api/notes/*` — 22 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/notes` | `GET`, `POST` | `listNotesAndHighlights`, `createNote` | `GET`: filter queries (`documentId`, `folderId`, `q`, `tag`, `category`, `pinnedOnly`, `includeVaultMeta`); `POST`: `createNoteSchema` | `200` notes+meta / `201 { note }` |
| `/api/notes/[id]` | `GET`, `PATCH`, `DELETE` | `notes/server` | `PATCH`: `updateNoteSchema` | `200 { note, updatedLinkedNotes? }` |
| `/api/notes/[id]/backlinks` | `GET` | `getNoteBacklinksAndOutgoing` | — | `200` backlinks + outgoing links |
| `/api/notes/daily` | `POST` | `getOrCreateDailyNote` | `{ date?, locale? }` | `201`/`200` daily note |
| `/api/notes/graph` | `GET` | `buildVaultGraph` | `?centerNoteId?&depth?&includeTags?&includeDocuments?&includeGhosts?&includeOrphans?` | `200` graph nodes & edges |
| `/api/notes/ai` | `POST` | `runNoteAiAction` | `{ action: refine\|summarize\|feynman_check\|generate_flashcards\|draft_from_unit\|synthesize_highlights\|rewrite_selection\|..., ... }` | AI payload |
| `/api/notes/cross-doc` | `POST` | `runCrossDocAiAction` | `{ action: compare_synthesize\|interleaved_flashcards, noteIds?, documentIds?, focusTopic?, count?, locale? }` | AI synthesis/flashcards |
| `/api/notes/assets` | `POST` | `saveNoteImageAsset` | Multipart `file` (<=10MB image) | `201 { asset }` |
| `/api/notes/assets/[fileName]` | `GET` | `resolveNoteImageAsset` | Path `fileName` | `200` binary image (immutable) |
| `/api/notes/folders` | `GET`, `POST` | `listNoteFolders`, `createNoteFolder` | `POST`: `{ name, parentId?, icon?, sortOrder? }` | `200 { folders }` / `201 { folder }` |
| `/api/notes/folders/[id]` | `PATCH`, `DELETE` | `updateNoteFolder`, `deleteNoteFolder` | `PATCH`: `{ name?, parentId?, icon?, sortOrder? }` | `200 { folder }` / `{ ok: true }` |
| `/api/notes/canvases` | `GET`, `POST` | `listNoteCanvases`, `createNoteCanvas` | `POST`: `{ title, folderId?, data? }` | `200 { canvases }` / `201 { canvas }` |
| `/api/notes/canvases/[id]` | `GET`, `PATCH`, `DELETE` | `notes/server` | `PATCH`: `{ title?, folderId?, data? }` | `200 { canvas }` |
| `/api/notes/canvas-ai` | `POST` | `runCanvasAiAction` | `{ action: synthesize\|expand\|generate_flashcards\|generate_diagram, canvasTitle?, cards?, focusPrompt?, diagramType?, ... }` | Canvas AI output |
| `/api/notes/shape-packs` | `GET` | `queryCompiledShapeCatalog` | `?q?&group?` | `200` shape pack catalog |
| `/api/notes/shape-packs/[id]` | `GET` | `getCompiledShapePackById` | `?q?&offset?&limit? (1..500)` | `200 { pack, totalShapes }` |
| `/api/notes/custom-shape-packs` | `GET`, `POST` | `listCustomShapePacks`, `upsertCustomShapePack` | `POST`: `{ pack? }` | `200 { packs }` / `201 { pack }` |
| `/api/notes/custom-shape-packs/[id]` | `GET`, `PUT`, `DELETE` | `notes/server` | `PUT`: `{ pack? }` | `200 { pack }` / `{ ok: true }` |
| `/api/notes/drawio-stencils` | `GET` | Local `libs/` + DNS-pinned fetch `drawio-libs` | `?path` (`*.xml`, whitelist, <=5MB) | `200 { path, source, xml }` |
| `/api/notes/vault/export` | `GET` | `exportVaultToZip` | — | `200` `application/zip` attachment |
| `/api/notes/vault/import` | `POST` | `importVaultFromZip` | Multipart `.zip` (<=50MB), `conflictMode?: skip\|overwrite\|duplicate` | `200 { summary }` |
| `/api/notes/vault/sync` | `GET`, `POST` | `getVaultSyncConfig`, `syncVaultWithLocalFolder` | `POST`: `{ directory, dryRun? }` | `200` config / `{ result }` |

#### Nhóm 10: Settings, Providers, AI Tasks, Profiles & Diagnostics (`/api/settings/*` — 15 routes)

| Path | Methods | Service / Xử lý | Input chính | Output / Status chính |
|---|---|---|---|---|
| `/api/settings/app` | `GET`, `PUT` | `getRawGlobalSettingsMap`, `saveAppSettings` | `PUT`: settings key-value map | `200 { settings }` / `{ ok: true }` |
| `/api/settings/resolved` | `GET` | `resolveAllSettings` | `?courseId?&documentId?` | `200 { context, resolved }` |
| `/api/settings/overrides` | `GET`, `PUT`, `DELETE` | `settings/server` | `scope` (`course`\|`document`), `scopeId`, `key`, `value` | `200` overrides / entry |
| `/api/settings/json` | `GET`, `PUT`, `DELETE` | `stripSecretsFromSettings`, `applySettingsJson`, `resetGlobalSettingsKeys` | `PUT`: `{ settings, mode?: merge\|replace }`; `DELETE`: `{ keys? }` | `200` export JSON / apply / reset count |
| `/api/settings/profiles` | `GET`, `POST` | `listSettingsProfiles`, `createSettingsProfile` | `POST`: `{ name, description?, icon?, settings? }` | `200 { profiles }` / `201 { profile }` |
| `/api/settings/profiles/[id]` | `PATCH`, `POST`, `DELETE` | `update/apply/deleteSettingsProfile` | `PATCH`: fields + `captureCurrent?`; `POST`: apply profile | `200 { profile }` / `{ ok: true }` |
| `/api/settings/providers` | `GET`, `POST` | `listProviders`, `createProvider` | `POST`: `createProviderSchema` (API key encrypted AES-256-GCM) | `200 { providers }` (masked) / `201` |
| `/api/settings/providers/[id]` | `PATCH`, `DELETE` | `updateProvider`, `deleteProvider` | `PATCH`: `updateProviderSchema` | `200` |
| `/api/settings/providers/[id]/clone` | `POST` | `cloneProvider` | `{ name?, model? }` | `201` cloned provider |
| `/api/settings/providers/models` | `POST` | `discoverProviderModels` | `{ providerId?, providerType?, baseUrl?, apiKey?, clearApiKey?, options? }` | `200 { ok, models }` / `400` |
| `/api/settings/providers/test` | `POST` | `testProviderConnection` | `testProviderSchema` (`testEmbedding?`) | `200` / `400` connection result |
| `/api/settings/ai-tasks/resolved` | `GET` | `inspectAiTask` | `?taskId&documentId?&courseId?&locale?` | `200` resolved runtime + provenance |
| `/api/settings/ai-tasks/test` | `POST` | `testAiTaskConfig` | `{ taskId, documentId?, courseId?, locale?, scope?, scopeId?, draftOverride? }` | `200` live test output |
| `/api/settings/diagnostics/summary` | `GET` | `getDiagnosticsSummary` | — | `200` latency/token/cost/error summary |
| `/api/settings/diagnostics/logs` | `GET`, `DELETE` | `list/clearAll/pruneAiRequestLogs` | `GET`: `?task?&status?&search?&limit?`; `DELETE`: `{ action?: clear\|prune }` | `200 { logs }` / `{ ok, deletedCount }` |

*Kiểm đếm tổng cộng: 7 + 12 + 10 + 7 + 3 + 10 + 22 + 25 + 22 + 15 = **133 API routes** (khớp 100% số lượng file `src/app/api/**/route.ts`).*

---
## 7. Các Engine Cốt Lõi & Thuật Toán

### 7.1 Pipeline Nạp Tài Liệu (Document Ingestion, Playwright & Multimodal Enrichment)

```mermaid
flowchart LR
    Input["Nguon dau vao\nFile Upload | Web URL | YouTube | Web Clipper"] --> Guard["Kiem tra an toan\nZIP Bomb Guard | SSRF DNS-Pin | 64MB/100MB Cap"]
    Guard --> Detect["Nhan dien dinh dang\ndocumentFormatRegistry (14 formats)"]
    Detect --> Parse["Adapter phan tich\npdf | docx | epub | html | pptx | xlsx | code | media..."]
    Parse -->|Web SPA / YouTube| PW["Sandboxed Playwright\nOffline Proxy + SSRF Route + 20s/35s Cap"]
    PW --> Parse
    Parse --> TOC["Trich xuat TOC & Units\nNative Outline -> Printed TOC -> Typography Scoring"]
    TOC --> Chunk["Cat Chunk chong lap\nmaxChars=1800, overlap=220"]
    Chunk --> Save["Luu SQLite + Trigger FTS5\ndocuments + document_chunks + document_chunks_fts"]
    Save -->|Image / Audio / Video| Enrich["Multimodal AI Enrichment\nVision / Gemini Resumable Files API (>14MB)"]
    Save --> Embed["Batched Embeddings (24/lo)\nFloat32 BLOB + sqlite-vec mirror"]
    Enrich --> Chunk
```

**14 Adapter hỗ trợ (`src/lib/adapters/`)**:
- **`pdf` (`pdf.ts`, `pdf-layout.ts`)**: `unpdf`, tối đa 2.000 trang. Ưu tiên outline gốc (4 cấp); nếu thiếu sẽ chạy `detectPdfStructureToc()` (đọc trang mục lục in + hiệu chỉnh lệch số trang + chấm điểm cỡ chữ/đậm/khoảng cách + loại bỏ header/footer lặp). Trang `< 40` ký tự nhìn thấy được đánh dấu vào `scannedPages` với `ocrStatus: "needed"`.
- **`md` & `txt` (`markdown.ts`)**: Trích YAML frontmatter (`title`, `author`), phân tích ATX/Setext nhận biết code fence, fallback tách khối theo dòng đậm/chữ hoa/đường phân cách (`smartSplitFlowBlocks`).
- **`docx` (`docx.ts`)**: Kiểm tra an toàn ZIP (`assertSafeZipArchive`), `mammoth.convertToHtml` kết hợp đọc trực tiếp `word/styles.xml` và `word/document.xml` (kế thừa `<w:outlineLvl>`, style tiếng Việt `Tiêu đề 1–4`), làm sạch qua `sanitize-html`.
- **`epub` (`epub.ts`)**: Đọc OPF manifest/spine, hỗ trợ cả EPUB 3 `<nav epub:type="toc">` và EPUB 2 `toc.ncx` (4 cấp), tách thông minh chương dài `> 4.500` ký tự.
- **`html` & Web URL (`html.ts`, `web-page.ts`, `render-page.ts`)**: `linkedom` + `prepareWebPage` (ưu tiên JSON-LD `articleBody`, `__NEXT_DATA__`, `noscript`, phát hiện paywall/password) + `@mozilla/readability` kèm lưới an toàn `<article>`/`<main>`. Trang SPA động được chạy trong **Playwright sandbox** (tối đa 2 browser đồng thời, 20s timeout, cuộn 5 bước lấy lazy content, giới hạn 10 MB).
- **`pptx` (`pptx.ts`, `pptx-structure.ts`, `pptx-charts.ts`)**: Tối đa 1.000 slide; trích theo thứ tự slide & section gốc, tiêu đề/nội dung, **nhãn & giá trị biểu đồ nhúng** (`extractChartText`), speaker notes, và tách tối đa 6 ảnh/slide (40 ảnh/file, 5 MB/ảnh) vào `uploads/<docId>_media/`.
- **`xlsx`/`xls`/`csv`/`tsv` (`spreadsheet.ts`)**: `exceljs` cho `.xlsx`, `@e965/xlsx` cho `.xls`, parser CSV/TSV 200 dòng/unit; giới hạn cứng **2.000.000 ô**.
- **`code` (`code.ts`)**: Hơn 20 đuôi ngôn ngữ + Jupyter `.ipynb` (tách cell & output); tệp mã nguồn chia 250 dòng/unit và tự lập mục lục hàm/lớp.
- **`image`, `audio`, `video`, `subtitles`, `youtube`, `file`**: Đọc kích thước ảnh (`image-size`), chuyển `.srt`/`.vtt` thành unit ~75s, tải phụ đề/chương YouTube công khai hoặc làm giàu nền qua `multimodal-enrich.ts` (tệp `> 14 MB` tải qua Gemini resumable Files API có host pinning và tự `DELETE` sau khi xong).

### 7.2 Pipeline Hybrid RAG & Grounded Citations (`src/lib/ai/retrieval/`)

```mermaid
flowchart LR
    Q["Cau hoi nguoi dung + Lich su chat"] --> RW["Query Rewrite (neu <130 ky tu / dai tu)\nTask: queryRewrite"]
    RW --> FTS["FTS5 BM25 (unicode61 remove_diacritics 2)\nHeading 2.0x | Content 1.0x | Mo rong d/đ"]
    RW --> VEC["Vector Cosine Search\nsqlite-vec vec0 (partition document_id)\nFallback: JS Float32Array scan"]
    FTS --> RRF["Reciprocal Rank Fusion (RRF)\nK=60 | w_fts=1.0 | w_vec=1.15"]
    VEC --> RRF
    RRF --> Rerank["LLM Listwise Reranker (temp=0)\nFallback: 0.75*RRF + 0.25*TokenCoverage"]
    Rerank --> Expand["Mo rong hang xom +-1 chunkIndex\n(Top 4 seeds) + Trich snippet <=150 ky tu"]
    Expand --> Budget["Cat ngu canh theo ngan sach\nKhong cat ngang LaTeX / Code / [[unit:N|Label]]"]
```

- **FTS5 tối ưu tiếng Việt (`fts.ts`)**: Lọc stopword Việt (có dấu & không dấu) + Anh, tối đa 14 token, tự mở rộng chữ `d` đầu từ thành `("d..."* OR "đ..."*)` để tìm chính xác không phân biệt `d`/`đ`, tính trọng số `bm25(document_chunks_fts, 2.0, 1.0)`.
- **Embedding & Vector Search (`vector.ts`, `vector-search.ts`, `src/db/vec.ts`)**: Gọi `embedMany()` theo lô 24 chunk (tối đa 6.000 ký tự/chunk), truyền `taskType: "RETRIEVAL_DOCUMENT"` / `"RETRIEVAL_QUERY"` với Google, chống chạy trùng `activeReindexJobs`, lưu đồng thời BLOB `Float32Array` và bảng ảo `vec_document_chunks`, lọc ngưỡng `similarity > 0.12`. Nếu `sqlite-vec` không khả dụng hoặc bị tắt, tự động chuyển sang quét cosine bằng JS không lỗi.
- **Đa tài liệu & Toàn sách (`hybrid.ts`, `context.ts`)**: `hybridRetrieveAcrossDocs()` giới hạn số chunk mỗi tài liệu (`maxPerDocument = max(2, ceil(limit/2))`) để đảm bảo độ đa dạng nguồn; `buildWholeDocumentContext()` gom cụm theo ranh giới TOC (tối đa 6 cụm) và chạy **Map-Reduce song song** khi tài liệu vượt 16.500 ký tự và > 14 chunk.
- **Tìm kiếm chính xác (`exact-search.ts`)**: Hợp nhất lại vùng chồng lấp giữa các chunk liền kề (`mergeOverlappingUnitChunks`) trước khi đếm khớp chính xác (tối đa 500 kết quả, 20 đoạn/unit).

### 7.3 Hệ Thống Multi-Provider AI, 29 AI Tasks, Structured Repair & Diagnostics

- **4 Loại Provider (`src/lib/ai/provider-factory.ts`)**: `openai`, `google`, `anthropic`, `openai-compatible` (dùng Vercel AI SDK v7). Mỗi provider lưu thư viện tối đa 50 model (`models_json`) gắn vai trò `chat`, `fast`, `vision`, `embedding`.
- **Tương thích Relay & Protocol (`openai-responses-compat.ts`, `provider-request-fetch.ts`)**:
  - Tự chọn OpenAI `responses` vs `chat` (`resolveOpenAiApiMode`), tự chuyển system/developer message sang `instructions`, ép `store: false`, chuyển SSE từ relay stream-only về JSON (`collectResponsesSseAsJson`).
  - Tự chuẩn hóa `baseUrl` (`/v1` Anthropic, `/v1beta` Google), tự thử lại 1 lần khi gặp `403 client_not_allowed` với CLI User-Agent phù hợp giao thức, thử lại `/v1/...` khi gặp 404, và tự tước tham số sampling bị model reasoning từ chối khi gặp 400.
- **Ma trận năng lực model (`model-capabilities.ts`)**: Tự nhận diện `supportsVision`, `supportsPdfNative`, `supportsAudioNative`, `supportsReasoning`, `supportsThinkingBudget`, `supportsNativeWebSearch`, `supportsNativeUrlContext`, `supportsNativeCodeExecution`, `supportsMixedProviderAndCustomTools`, `supportsPromptCaching`, và tách `<think>` qua `extractReasoningMiddleware`.
- **29 Tác vụ AI chia 7 nhóm (`src/core/ai-tasks/`, `src/features/settings/ai-tasks/`)**:
  - `chat` (6): `readerChat`, `standaloneChat`, `courseChat`, `chatFollowups`, `chatCompaction`, `chatSubagent`
  - `reader` (3): `quickAi`, `summary`, `tocExtraction`
  - `study` (6): `flashcards`, `flashcardAssist`, `quiz`, `quizGrading`, `mindmap`, `studyCoach`
  - `courses` (3): `studioGenerate`, `studioAudio`, `courseOverview`
  - `notes` (3): `noteAi`, `canvasAi`, `crossDocSynthesis`
  - `media` (4): `ocr`, `visionQa`, `videoAnalysis`, `speechTranscription`
  - `rag` (4): `embedding`, `rerank`, `queryRewrite`, `structuredRepair`
- **Hợp nhất đa tầng & Binding tại ranh giới SDK (`ai-task-runtime.ts`, `task-model-binding.ts`)**: Hợp nhất từng trường theo thứ tự ưu tiên tăng dần `Default < Role/Provider < Global < Course < Document < Explicit Session`, sau đó bọc `LanguageModelV4` / `EmbeddingModelV4` để tự áp dụng prompt template, timeout (5s–300s), retry/fallback chain (chỉ retry khi lỗi tạm thời `429`/`408`/`504`/`5xx` và chưa bắt đầu stream; embedding chỉ fallback cùng tên model để không trộn không gian vector), và ghi telemetry vào `ai_request_logs` kèm ước tính chi phí USD (`MODEL_PRICING_PER_1M`) đã che giấu bí mật (`redactSecretsInText`).
- **Structured JSON & LaTeX Repair (`structured.ts`, `json-repair.ts`, `mermaid-repair.ts`)**:
  - Dùng chung một hạn chót (`deadlineAt`, mặc định 90s), cộng thêm headroom `+8.192` token (trần 16.384 / 24.576) khi model reasoning bật.
  - 3 Pha: (1) Native `Output.object({ schema })` → (2) `generateText` + `stripReasoningAndOuterFence()` + `repairUnescapedBackslashesInStrings()` (nhận diện ngữ cảnh công thức toán `$...$`/`$$...$$` để không làm hỏng `\frac`, `\theta`, `\beta`, `\right`, `\text`) + `stripTrailingCommasOutsideStrings()` → (3) AI self-repair dùng tác vụ `structuredRepair`.

### 7.4 Kiến Trúc Agentic Chat Harness, Toàn Bộ Tools, Approvals & Extension Studio

```mermaid
sequenceDiagram
    participant U as User / UI
    participant H as Hook Runner & Skill Router
    participant L as Harness Loop Controller
    participant M as LLM + Tool Recovery (DSML/XML)
    participant T as Scoped Tools / MCP / Custom Tools
    participant A as Approval Checkpoint / Action Card

    U->>H: Gui tin nhan / /command / @mention
    H->>H: Chay before_send hooks + Skill Auto-Router
    H->>L: Khoi tao Step Budget + Context Engine + DoomLoopGuard
    loop Moi buoc Agentic (max dynamic budget)
        L->>M: Stream LLM (co tool definitions + OffloadStore)
        M-->>L: Text / Reasoning / Tool Calls (hoac DSML/XML recovery)
        L->>H: Chay before_tool_call hooks + evaluateToolPermission
        alt Risk = safe (Read-only)
            L->>T: Thuc thi tool (Doc/Note/Study/Search/MCP/Sandbox)
            T-->>L: Ket qua (offload neu qua lon -> read_tool_output)
        else Risk = review / dangerous (Write / CLI / Propose)
            L->>A: Luu Action Card / Checkpoint (paused_for_approval)
            A-->>U: Hien the duyet Human-in-the-Loop
            U->>A: Approve / Edit / Reject / Approve Always
            A->>T: Thuc thi giao dich tu payload da luu trong DB
        end
        L->>H: Chay after_tool_call hooks
    end
    L->>H: Chay after_response hooks + Luu chat_messages & usage
    L-->>U: NDJSON Stream hoan tat
```

**Danh mục đầy đủ các AI Tools tích hợp**:
1. **Document (`chat.document-tools`)**: `read_document_units`, `search_document_exact`, `search_document_semantic`, `get_document_outline`, `read_user_annotations`, `navigate_viewer_to_passage`, `propose_create_flashcards`, `propose_create_bookmark`, `propose_create_highlight_note`.
2. **Notes & Vault (`chat.note-tools`)**: Đọc (`search_user_notes`, `read_user_note`, `inspect_note_vault`, `read_note_canvas`, `read_daily_note`, `search_highlights`); Đề xuất ghi duyệt tay (`propose_create_note`, `propose_update_note`, `propose_delete_note`, `propose_daily_note`, `propose_create_folder`, `propose_update_folder`, `propose_delete_folder`, `propose_create_canvas`, `propose_update_canvas`, `propose_delete_canvas`).
3. **Study (`chat.study-tools`)**: Đọc (`search_flashcards`, `get_flashcard_stats`, `list_quizzes_and_attempts`, `read_document_summaries`, `get_study_progress_and_mastery`); Đề xuất ghi (`propose_update_flashcard`, `propose_delete_flashcard`, `propose_create_quiz`, `propose_create_summary`).
4. **Workspace Bridge & UI Control (`chat.workspace-bridge-tools`)**: Điều khiển UI (`open_studio_tab`, `open_note_in_studio`, `launch_remedial_quiz`, `start_flashcard_review`); Đọc xuyên workspace (`search_workspace_library`, `inspect_document_details`, `search_other_document_exact`, `inspect_course_details`, `read_course_studio_item`); Đề xuất ghi (`propose_update_highlight`, `propose_delete_highlight`, `propose_update_document_metadata`, `propose_update_learner_profile`, `propose_create_course_studio_item`).
5. **Standalone Workspace Tools**: `search_library_documents`, `read_document_excerpt`, `list_courses`, `propose_create_flashcards`, `propose_create_bookmark`, `propose_create_highlight_note`.
6. **Workspace Files & JS Sandbox**: `list_workspace_files`, `read_workspace_file`, `search_workspace_files`, `inspect_spreadsheet`, `run_workspace_js` (Node `vm` sandbox).
7. **Artifacts & File Generation (`chat.artifacts`)**: `read_artifact`, `write_artifact`, `create_artifact_file` (sinh DOCX, XLSX, PPTX, EPUB, CSV, HTML, SVG, MD, ZIP).
8. **Research, Memory, Skills & Harness**: `remember_user_fact`, `search_user_memory`, `update_task_plan`, `fetch_multiple_urls`, `load_skill`, `read_skill_reference`, `read_tool_output`, `delegate_subagent` (subagent chỉ được dùng nhóm tool đọc an toàn).
9. **Provider-Native & Safe Fallbacks**: Google (`google_search`, `url_context`, `code_execution`), OpenAI Responses (`web_search`, `code_interpreter`), Anthropic (`web_search`, `web_fetch`, `code_execution`), và fallback phía server của PageWise (`web_search` DuckDuckGo/Wikipedia, `fetch_web_url` DNS-pinned + Readability, `code_execution` Node `vm` bị tắt khi `PAGEWISE_PUBLIC=1`).
10. **Extension Meta-Tools & Dynamic Tools**: `inspect_chat_extensions`, `test_custom_tool_draft`, `propose_upsert_{custom_tool,command,skill,hook,plugin_bundle}`; cùng tool động `custom_<slug>`, `plugin_<id>_<name>`, `mcp_<slug>_<name>`.

**Human-in-the-Loop Approval Actions (`actionApprovalRegistry`)**:
- Mọi thao tác ghi nhạy cảm được lưu vào `parts_json` của tin nhắn assistant dưới dạng `action-card` và thực thi giao dịch trực tiếp từ bản ghi server (không tin payload client gửi lên), có kiểm tra xung đột phiên bản (`expectedUpdatedAt`) cho Notes.
- 3 handler chính: `note_action` (10 hành động note/folder/canvas), `workspace_action` (9 hành động flashcard/quiz/summary/highlight/metadata/profile/course studio), và `extension_action` (6 hành động cài/bật/tắt extension & thực thi CLI sau khi rà soát lại `argv`).

**Slash Commands, Skills & Extension Studio v2**:
- **15 lệnh Reader/Standalone**: `/explain-page`, `/summarize`, `/translate`, `/compare`, `/note`, `/flashcards`, `/quiz`, `/diagram`, `/web`, `/plan`, `/grill-me`, `/analyze`, `/artifact`, `/export`, `/skill`.
- **8 lệnh Course Notebook**: `/compare`, `/contradictions`, `/summarize`, `/quiz`, `/flashcards`, `/deep-research`, `/timeline`, `/explain-eli5`.
- **7 Skills cài sẵn**: `extension-architect`, `data-spreadsheet-analyst`, `codebase-reviewer`, `document-writer`, `deep-researcher`, `study-designer`, `workspace-summarizer`.
- **7 Custom Tool Engines**: `lookup`, `template`, `http` (domain allowlist + DNS pinning + tiêm `{{secret.KEY}}` + tự xóa bí mật khỏi output), `js_sandbox`, `workflow` (tối đa 24 bước, chiều sâu 6, tổng ngân sách 48 bước, nhánh tiến forward-only), `cli` (`spawn` không shell, allowlist mặc định `["git"]`, 15s, 64 KB, bắt buộc duyệt khi có biến `{{...}}`), `mcp`.
- **Đồng bộ cục bộ (`local-sync-service.ts`)**: Đồng bộ `*.pagewise.json` hoặc thư mục plugin (`plugin.json`, `skills/*.md`, `tools/*.js`) từ `<PAGEWISE_DATA_DIR>/plugins` hoặc `.pagewise/plugins`. Mọi gói mới/sửa khi import luôn đặt `enabled: 0` để người dùng duyệt trước khi kích hoạt.

### 7.5 Learning Science Engines (`src/lib/learning/`)

```mermaid
stateDiagram-v2
    [*] --> New : Tao the (QA / Cloze / Occlusion)
    New --> Learning : Cham Again / Hard / Good
    New --> Review : Cham Easy
    Learning --> Review : Hoan thanh buoc hoc
    Review --> Review : Cham Hard / Good / Easy (tang Stability)
    Review --> Relearning : Cham Again (tang Lapses)
    Relearning --> Review : Phuc hoi thanh cong
    Relearning --> Leech : Lapses >= leechThreshold (mac dinh 5)
    Leech --> Review : AI Rewrite Leech / Unsuspend
```

- **FSRS-6 (`fsrs.ts`)**: Dựa trên `ts-fsrs@^6.0.1` với `enable_fuzz: true`, `enable_short_term: true`, tùy chỉnh `requestRetention` (`[0.7, 0.99]`), `maximumInterval` (`[30, 36500]` ngày) và `customWeights` (17, 19 hoặc 21 trọng số). `previewNextIntervals` tắt fuzz để nhãn nút chấm điểm ổn định.
- **Cloze Engine (`cloze.ts`)**: Quét ngoặc cân bằng hỗ trợ `{{cN::answer}}`, `{{cN::answer::hint}}`, ngoặc lồng LaTeX (`{{c1::$\frac{a}{b}$}}`) và escape ký tự. Phát hiện trùng thẻ (`isDuplicateCard`) bằng khớp chuẩn hóa (`>= 20` ký tự) hoặc độ tương đồng Jaccard token `>= 0.68`.
- **Công thức Chấm Điểm Mastery Theo Unit (`mastery.ts`, `quiz-evidence.ts`)**:
  - Suy giảm điểm Quiz theo thời gian (`computeQuizDecayFactor`): ân hạn 14 ngày, sau đó giảm `0.008`/ngày, sàn `0.72`. Câu chấm AI bị lỗi (`gradingStatus === "failed"`) bị bỏ qua để không xóa thành tích cũ.
  - Điểm tổng hợp là trung bình có trọng số của các tín hiệu hiện có:
    - **Quiz accuracy (đã suy giảm)**: trọng số `0.45`
    - **Feynman Check mới nhất của unit**: trọng số `0.35`
    - **FSRS Flashcard score** (`retrievability * 70 + min(1, stability / 14) * 30 - min(35, recent30dAgain * 15) - (isDue ? 8 : 0)`): trọng số `0.25`
  - **Phân loại trạng thái Unit**: `untested` (chưa có tín hiệu) | `weak` (điểm `< 65` hoặc quiz `< 70%` có câu sai hoặc có thẻ chật vật/lapsed hoặc Feynman `< 68`) | `developing` (điểm `< 82` hoặc có câu quiz sai hoặc mới có 1 câu/1 tín hiệu) | `strong` (`>= 82`).
- **Adaptive Study Plan (`study-plan.ts`)**: Điền đầy quỹ thời gian học còn lại trong ngày (mặc định 30 phút, kẹp 5–480 phút) tối đa 4 bước ưu tiên (`review_flashcards`, `remedial_quiz`, `socratic_drill`, `feynman_check`, `build_quiz`, `continue_reading`, `revisit`), phần dư đưa vào `optionalSteps`.
- **Bộ Xuất Dữ Liệu (`anki-apkg.ts`, `exporter.ts`)**:
  - **Anki `.apkg`**: Dựng trực tiếp cơ sở dữ liệu SQLite `collection.anki21` (`col`, `notes`, `cards`, `revlog`, `graves`) + tệp `media` + nhúng ảnh trong gói DEFLATE ZIP; hỗ trợ thẻ Basic, Cloze đa ordinal, chuyển KaTeX sang MathJax Anki (`\(...\)` / `\[...\]`), và lớp mặt nạ HTML cho Image Occlusion.
  - **Anki TSV & Obsidian Markdown**: Xuất TSV có `#html:true` và Markdown có YAML frontmatter chuẩn Obsidian.

### 7.6 Hệ Thống Thư Viện Hình Khối (`libs/`, `assets/shape-packs/`, `src/lib/shape-library/`)

- **Quy mô tài sản**: **103** tệp draw.io `<mxlibrary>` + **45** stencil phần cứng Arista `.svg` biên dịch thành **103 gói `.pack.json.gz`** + `catalog.json` chứa **41.256 hình khối** (định dạng v2) bao phủ cloud, mạng, devops, bảo mật, UI, biểu tượng hệ thống (Azure, Fabric, Office365, OCI, Fortinet, Arista, Carbon, Material, Phosphor, Tabler, Font Awesome, GitLab, Octicons, v.v.).
- **Làm sạch & Phân loại màu (`svg-sanitizer.ts`)**: Loại bỏ toàn bộ thẻ nguy hiểm (`script`, `foreignObject`, `iframe`, `object`, `embed`, `animate*`), sự kiện `on*`, URL độc hại; tự động phân loại `colorMode`: `"preserve"` (đa màu/gradient) hoặc `"tintable"` (`currentColor` thích ứng theme sáng/tối của Canvas).
- **CLI (`scripts/shape-library-cli.ts`)**: `shapes:compile`, `shapes:validate`, `shapes:export-mxlibrary`, `pack-svg-dir`.

---

## 8. Bảo Mật, Quyền Riêng Tư & Phòng Thủ Chiều Sâu

### 8.1 Kiểm Soát Truy Cập & Mô Hình Mạng (`src/middleware.ts`, `src/lib/security/request-guard.ts`)

1. **Loopback Enforcement**: Mặc định bind `127.0.0.1`. Nếu `PAGEWISE_BASIC_AUTH_USER` & `PAGEWISE_BASIC_AUTH_PASS` chưa bật mà nhận request từ host không phải loopback (`localhost`/`127.0.0.1`/`[::1]`) hoặc `PAGEWISE_HOST` không phải loopback → trả ngay **`403 Forbidden`**.
2. **HTTP Basic Auth (Constant-Time)**: So sánh bằng `constantTimeEqual()` chống timing attack (`realm="PageWise"`). Nếu chỉ đặt 1 trong 2 biến `USER`/`PASS` → trả **`503 Service Unavailable`** (fail-closed).
3. **Public / Cloud Hardening (`PAGEWISE_PUBLIC=1`, `PAGEWISE_CLOUD_MODE=1`)**: Tự động vô hiệu hóa local stdio MCP, Custom CLI tools, đồng bộ thư mục plugin cục bộ, server-side JS code execution sandbox, fallback API key từ env, và siết danh sách host AI provider (`PAGEWISE_PROVIDER_HOSTS`).
4. **CSRF / Origin / Content-Type / Body Cap**: Mọi mutation `/api/*` kiểm tra `Origin` khớp `Host`, kiểm tra `Sec-Fetch-Site` (`same-origin` hoặc `none`), yêu cầu `application/json` hoặc `multipart/form-data`, và giới hạn thân yêu cầu **64 MB** (`413`). Ngoại lệ duy nhất là `/api/clipper` sử dụng CORS allowlist (`PAGEWISE_CLIPPER_ORIGINS`) và xác thực `X-PageWise-Clipper-Token` (`PAGEWISE_CLIPPER_TOKEN`).

### 8.2 Mã Hóa Bí Mật Tại Chỗ (`src/lib/crypto.ts`)

- **Thuật toán**: **AES-256-GCM** (IV ngẫu nhiên 12 byte + Auth Tag, lưu dạng `base64(iv):base64(tag):base64(ciphertext)`).
- **Dẫn xuất khóa**: `SHA-256(secret)` với `secret` tối thiểu 32 ký tự lấy từ `PAGEWISE_SECRET` hoặc tự sinh 32 byte ngẫu nhiên lưu tại `<dataDir>/.secret` với quyền file `0o600` (tạo nguyên tử `wx`).
- **Phạm vi áp dụng**: `ai_providers.api_key_encrypted`, `chat_mcp_servers.{headers_encrypted,env_encrypted}`, `chat_extension_secrets.value_encrypted`.
- **Chống rò rỉ khóa**: UI chỉ nhận `api_key_masked` (`abcd••••wxyz`); đổi `baseUrl` của provider yêu cầu nhập lại API key (`requiresApiKeyReentry`); `stripSecretsFromSettings()` tước toàn bộ khóa khi export Settings JSON; `redactSecretsInText()` xóa token khỏi logs và phản hồi HTTP custom tools.

### 8.3 Phòng Thủ Đầu Vào, Mạng & Cô Lập Thực Thi (`src/lib/security/`)

| Mối đe dọa | Cơ chế phòng thủ thực tế trong mã nguồn |
|---|---|
| **SSRF & DNS Rebinding** | `url-guard.ts` chặn toàn bộ dải IPv4/IPv6 riêng tư, loopback, link-local/cloud metadata (`169.254.x.x`), CGNAT, NAT64, Teredo, 6to4, `*.local`/`*.internal`. `safe-fetch.ts` (`fetchExternalWithPinnedDns`) ghim kết nối TCP trực tiếp vào IP đã kiểm duyệt, chặn credential trong URL, giới hạn 3 lớp nén & giới hạn byte sau giải nén (`decodeHttpBody`). |
| **Path Traversal & Symlink Escape** | `media-path.ts` (`resolveSafeDocumentMediaPath`) kiểm tra regex ID & segment, xác minh `path.resolve` và `fs.realpathSync` nằm nghiêm ngặt trong `<uploads>/<docId>_media/`. Tương tự cho note assets, chat attachments và generated files. |
| **ZIP Bomb** | `zip-safety.ts` kiểm tra luồng trước khi giải nén: tối đa 6.000 mục, 200 MB tổng giải nén, 80 MB/tệp đơn. |
| **XSS & SVG Injection** | `client-sanitize.ts` (`sanitizeRichHtml`, `sanitizeSvgMarkup`), `svg-sanitizer.ts` (shape packs), `sanitize-html` (DOCX/EPUB/HTML), header `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment` + `Content-Security-Policy: sandbox` cho tệp không phải PDF/media tại `/api/documents/[id]/file`, và Shadow DOM cô lập cho PPTX. |
| **Sandbox Thực Thi Mã & Trình Duyệt** | JS Sandbox chạy trong Node `vm` với `microtaskMode: "afterEvaluate"`, `codeGeneration: { strings: false, wasm: false }`, timeout 100ms–10s. Playwright URL renderer chạy `chromiumSandbox: true`, `offline: true`, `--host-resolver-rules=MAP * ~NOTFOUND`, `--proxy-server=http://blocked.invalid:1`, chặn WebRTC/QUIC/ServiceWorker và chỉ cho request đi qua bộ định tuyến kiểm SSRF. Web/React Artifact chạy trong iframe `srcDoc` có Strict CSP mặc định. |

---

## 9. Vận Hành, Đóng Gói, Biến Môi Trường & Kiểm Thử

### 9.1 Bảng Đầy Đủ Biến Môi Trường (`process.env.*`)

| Biến môi trường | Mặc định | Mục đích |
|---|---|---|
| `PAGEWISE_DATA_DIR` | `./data` | Thư mục gốc chứa `pagewise.db`, `.secret`, `uploads/`, `note-assets/`, `course-audio/`, `plugins/`. |
| `PAGEWISE_HOST` | `127.0.0.1` | Địa chỉ bind server (`0.0.0.0` cho LAN bắt buộc kèm Basic Auth). |
| `PORT` | `3000` | Cổng HTTP (nếu chưa đặt và cổng 3000 bận, tự dò `3001`–`3020`). |
| `PAGEWISE_OPEN` | _(unset)_ | Đặt `"1"` để tự mở trình duyệt khi khởi động. |
| `PAGEWISE_USE_PORTABLE_NODE` | _(unset)_ | Đặt `"1"` để ép launcher dùng Portable Node 24 LTS trong `.pagewise/runtime/node-v24`. |
| `PAGEWISE_BUILD_CPUS` | Tự chỉnh theo RAM | Số worker biên dịch Next.js (`experimental.cpus`, 1–8). |
| `PAGEWISE_SECRET` | Tự sinh `<dataDir>/.secret` | Khóa chính (>=32 ký tự) mã hóa AES-256-GCM cho API keys và secrets. |
| `PAGEWISE_BASIC_AUTH_USER` / `PASS` | _(unset)_ | Bật HTTP Basic Auth (bắt buộc khi mở truy cập LAN). |
| `PAGEWISE_CLIPPER_ORIGINS` | _(empty)_ | Danh sách origin CORS (ngăn cách dấu phẩy) cho `/api/clipper` (vd `chrome-extension://<id>`). |
| `PAGEWISE_CLIPPER_TOKEN` | _(unset)_ | Token bảo vệ `X-PageWise-Clipper-Token` cho `/api/clipper`. |
| `PAGEWISE_PUBLIC` / `PAGEWISE_CLOUD_MODE` | _(unset)_ | Chế độ public/cloud: tắt local stdio MCP, CLI tools, JS sandbox, env API key fallback; bật allowlist provider. |
| `PAGEWISE_PROVIDER_HOSTS` | _(unset)_ | Hostname AI provider bổ sung được phép khi `PAGEWISE_PUBLIC=1`. |
| `PAGEWISE_ENABLE_LOCAL_MCP` | Bật (khi local) | Đặt `"0"`/`"false"` để tắt local stdio MCP, CLI tool và đồng bộ plugin cục bộ. |
| `PAGEWISE_ALLOW_LOCAL_HTTP` | _(unset)_ | Đặt `"1"` để cho phép Custom HTTP tool gọi loopback (chỉ khi local tools bật). |
| `PAGEWISE_DISABLE_SQLITE_VEC` | _(unset)_ | Đặt `"1"` để tắt `sqlite-vec` và dùng JS Float32 cosine fallback. |
| `PAGEWISE_CHROMIUM_PATH` | Tự dò / Edge | Đường dẫn trình duyệt Chromium/Edge cho Playwright URL rendering. |
| `PAGEWISE_URL_RENDER` | Bật | Đặt `"0"` để tắt headless browser render URL/YouTube. |
| `PLAYWRIGHT_BROWSERS_PATH` | Mặc định Playwright | Thư mục cache trình duyệt Playwright (được `doctor` kiểm tra). |
| `TZ` | Múi giờ hệ thống | Múi giờ IANA xác định ranh giới ngày học & export (vd `Asia/Ho_Chi_Minh`). |
| `RAYON_NUM_THREADS` / `NODE_OPTIONS` | `4` / tự chỉnh RAM | Tối ưu luồng Turbopack và heap Node (`2048`–`6144 MB`). |
| `PW_BROWSER` / `PW_BROWSER_CHANNEL` / `CHROMIUM_EXECUTABLE_PATH` / `PW_SETTINGS_SCREENSHOTS` | _(unset)_ | Cấu hình trình duyệt & chụp ảnh cho các kịch bản `smoke-*.mjs`. |

### 9.2 Cơ Chế Khởi Chạy 1-Click, Smart Build & Doctor

- **1-Click Launchers (`start.bat`, `start.sh`, `start.command`)**: Kiểm tra Node hệ thống có phải bản LTS chẵn `>= 24` không. Nếu thiếu hoặc không tương thích (tránh lỗi native addon trên bản Node lẻ như v23/v25), launcher tự tải bản **Portable Node 24 LTS** từ `nodejs.org/dist/latest-v24.x/`, xác thực **SHA-256** với `SHASUMS256.txt`, giải nén vào `.pagewise/runtime/node-v24/` rồi gọi `scripts/start-standalone.mjs --open`.
- **Smart Runner (`scripts/start-standalone.mjs` + `local-runtime.mjs`)**:
  - Kiểm tra `/api/health` tránh chạy trùng; tự chọn cổng rảnh `3001–3020` nếu `3000` đang bận.
  - Tự phát hiện thư mục dữ liệu legacy đơn lẻ trong `data/workspaces/<id>/`.
  - Đồng bộ `public/pdf.worker.min.mjs`, cài lại `npm ci` nếu đổi lockfile/OS/Node ABI, và tính **SHA-256 fingerprint** trên `src/`, `public/`, `drizzle/`, config + Node ABI để chỉ build lại `.next` khi thực sự có thay đổi (hoặc khi truyền `--rebuild`).
  - `next.config.ts` tách biệt thư mục dev (`.next-dev`) và prod (`.next`), cấu hình `serverExternalPackages` cho native/heavy libs (`better-sqlite3`, `sqlite-vec`, `playwright-core`, `exceljs`, `pdfjs-dist`, `unpdf`, `linkedom`, `sanitize-html`), và `scripts/verify-traces.mjs` dọn sạch mọi tham chiếu `./data` khỏi `.next/**/*.nft.json`.
- **Chẩn đoán 10 điểm (`npm run doctor [-- --fix | --json]`)**: Kiểm tra Node LTS, npm, đường dẫn Windows, dependencies, nạp thực tế `better-sqlite3` & `sqlite-vec`, đồng bộ PDF worker, quyền ghi `data/`, hồ sơ RAM/build và trình duyệt Playwright.

### 9.3 Danh Mục NPM Scripts & Công Cụ CLI

| Lệnh | Mục đích |
|---|---|
| `npm start [-- --open \| --rebuild]` | Smart runner tự động cài/build khi cần và chạy production server. |
| `npm run dev` / `dev:webpack` | Dev server dùng Turbopack (mặc định, cô lập ở `.next-dev`) hoặc Webpack. |
| `npm run build` | Build production + chạy `verify-traces.mjs`. |
| `npm run check` | Cổng kiểm chứng bắt buộc: `typecheck` (`tsc --noEmit`) + `lint` (ESLint) + `test` (Vitest). |
| `npm run doctor [-- --fix]` | Chẩn đoán và tự sửa lỗi môi trường/native addons. |
| `npm run browser:install` | Cài `chromium --only-shell` cho Playwright URL/YouTube rendering. |
| `npm run db:generate` / `db:studio` | Sinh migration Drizzle vào `drizzle/` / mở Drizzle Studio. |
| `npm run scaffold:feature -- <name>` | Tạo khung feature mới chuẩn dual-barrel + settings descriptor. |
| `npm run scaffold:ai-task -- <group> <id>` | Tạo và nối mô tả AI task mới vào danh mục Settings. |
| `npm run scaffold:tool -- <feature> <name>` | Tạo AI Tool plugin gắn đúng `aiToolRegistry`. |
| `npm run shapes:compile` / `validate` / `export-mxlibrary` | Biên dịch, kiểm chứng và xuất thư viện hình khối Canvas. |
| `npm run smoke:local` / `smoke:office` | Kiểm thử E2E production server (notes, reader, clipper, XLSX) và Artifact Office Editors trên Playwright (cùng các script `smoke-extensions`, `smoke-settings`, `smoke-ai-tasks`, `smoke-notes-canvas`, `smoke-chat-*`). |

### 9.4 Chiến Lược Kiểm Thử (`vitest.config.mts`, `tests/`)

- **Quy mô**: **134 bộ kiểm thử `tests/**/*.test.ts`** + `tests/extension-fixture.ts` + `tests/evals/rag-eval.ts`. Chạy trên `environment: "node"`, `maxWorkers: 4` (2 trên CI).
- **Quy tắc cô lập dữ liệu tuyệt đối**: Mọi test DB/service đều tạo thư mục tạm bằng `fs.mkdtempSync`, gán `PAGEWISE_DATA_DIR`, gọi `resetDbForTests()` trong `beforeEach`/`afterEach` và dọn thư mục tạm — không bao giờ chạm vào `./data/pagewise.db`.
- **Các nhóm kiểm thử trọng yếu**: Architecture contract tests (`architecture-contracts.test.ts`), AI providers/task studio/structured repair, Agentic harness (phase 1–4) & DSML recovery, Chat Extensions engines/workflows/hooks/local-sync/self-authoring, MCP client & Skills, Artifacts codecs/formulas/sandbox/revisions, Courses RAG/Studio/Audio/Exams, Notes Vault/Graph/Canvas/draw.io/Shape Packs, FSRS/Cloze/Mastery/Anki `.apkg`, Hybrid RAG/FTS5/`sqlite-vec`, Document Adapters & Security (SSRF, ZIP bomb, path traversal, request guard, crypto).

---

## 10. Giới Hạn Hiện Tại & Định Hướng Mở Rộng (Tách Biệt Với As-Is)

> *Lưu ý: Phần này tổng hợp khách quan các giới hạn kỹ thuật hiện hữu và dư địa mở rộng suy ra trực tiếp từ kiến trúc mã nguồn hiện tại, tách biệt hoàn toàn với phần đặc tả As-Is ở các mục 1–9.*

### 10.1 Giới Hạn Kỹ Thuật Hiện Tại

1. **Mô hình Đơn người dùng Cục bộ (Single-User Local-First)**: Phiên bản hiện tại không có xác thực đa người dùng, phân quyền RBAC hay đồng bộ đám mây; mọi người có thể truy cập endpoint đều dùng chung một thư viện SQLite. Việc mở rộng qua LAN chỉ dừng ở lớp bảo vệ HTTP Basic Auth và không khuyến nghị phơi bày trực tiếp ra Internet công cộng.
2. **Thư mục `auth` còn sót vỏ rỗng**: `src/features/auth/` và `src/app/api/auth/*` vẫn còn các thư mục trống chưa dọn sạch sau đợt chuyển sang local-first (không chứa tệp mã nguồn nào và route `/api/auth/*` trả 404).
3. **Ràng buộc đồng thời của SQLite Single-Writer**: Dù đã bật WAL và `busy_timeout = 5000`, SQLite chỉ cho phép một tiến trình ghi đồng thời; tác vụ nền nặng như reindex embedding hàng loạt hoặc OCR nhiều trang có thể cạnh tranh ghi nhẹ với tương tác tức thời.
4. **Một số UI Component & Hook vẫn còn lớn**: Như ghi nhận trong `docs/ARCHITECTURE.md`, dù đã hoàn tất Phase 1–4 tái cấu trúc cốt lõi, một vài tệp giao diện trung tâm (`NoteEditor`, `VaultWorkspace`, `ObsidianEditor`, `CanvasStage`, `useChatSession`, `useStandaloneChat`) vẫn cần tiếp tục tách nhỏ dần theo từng PR để nằm dưới ngưỡng cảnh báo ESLint 450 dòng.
5. **Phụ thuộc năng lực bên ngoài cho tác vụ nâng cao**: Render trang web SPA / bảng transcript YouTube phụ thuộc Chromium/Edge Playwright; chuyển lời nói YouTube hoặc phân tích video/OCR chất lượng cao phụ thuộc model đa phương thức được cấu hình (như Google Gemini Vision); render PPTX gốc có thể khác PowerPoint thật với SmartArt/biểu đồ phức tạp hoặc font thiếu cục bộ.

### 10.2 Định Hướng Mở Rộng Tự Nhiên Theo Kiến Trúc Có Sẵn

- **Mở rộng qua các Open Plugin Sockets chưa có built-in**: `src/core/` đã thiết kế sẵn hợp đồng nhưng chưa có built-in mặc định cho `chatEngineRegistry`, `contextProviderRegistry`, `providerHookRegistry` và `embeddingHookRegistry` — tạo điểm cắm sạch để bổ sung chat surface mới, bộ tiêm ngữ cảnh tùy biến (vd lịch học/tài liệu ngoài), middleware quan sát/cache AI provider hoặc mô hình embedding cục bộ (ONNX/Transformers.js).
- **Chuẩn hóa thêm AI Tasks & Settings Modules**: Dùng `npm run scaffold:feature`, `npm run scaffold:ai-task` và `npm run scaffold:tool` để bổ sung miền học tập mới (vd Writing Lab, Pronunciation Coach, Code Lab) mà không làm phình các service hiện tại.
- **Hệ sinh thái Extension & Shape Packs cộng đồng**: Nền tảng Extension Studio v2 (`*.pagewise.json` + đồng bộ thư mục cục bộ) và Shape Library CLI (`shapes:compile` / `export-mxlibrary`) cho phép phân phối và tái sử dụng bộ công cụ, kỹ năng học thuật và bộ stencil chuyên ngành mà không cần biên dịch lại ứng dụng.
