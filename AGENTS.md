---
description: Mandatory engineering, architecture, security, and verification rules for all AI agents and contributors working on PageWise.
summary: Binding PageWise rules covering non-negotiable red lines, fast navigation, dual-barrel feature boundaries, plugin sockets, AI task runtime, DB migrations, i18n parity, security guards, and mandatory eval gates.
---

# AGENTS.md — PageWise Mandatory Engineering & AI Rules

> **ENFORCEMENT STATUS: MANDATORY (`always_on` workspace rule).**
> Every AI coding agent and contributor operating anywhere inside this repository **MUST** obey this file without exception. Rules marked **MUST** / **NEVER** are non-negotiable. If a task conflicts with any rule below, **STOP** and ask the user for explicit approval before deviating.

---

## 0. Non-Negotiable Red Lines (NEVER Violate)

1. **NEVER leak server code into client barrels or `src/core/`**: No `@/db`, `node:fs`, `node:path`, `better-sqlite3`, or `@/features/*/server` in `src/core/**` or `src/features/*/index.ts`.
2. **NEVER deep-import across features**: Outside a feature folder, import ONLY from `@/features/<name>` (client/shared) or `@/features/<name>/server` (server-only).
3. **NEVER hand-edit raw `CREATE TABLE` SQL in `src/db/index.ts`**: Edit `src/db/schema/*.ts` and generate migrations with `npm run db:generate`.
4. **NEVER touch `./data/pagewise.db` or `./data/.secret` in tests or scripts**: Always isolate with a temp `PAGEWISE_DATA_DIR` and call `resetDbForTests()` in `beforeEach` / `afterEach`.
5. **NEVER bypass security guards**: Never use raw `fetch()` on user-supplied/external URLs, never skip request/body validation, never inject unsanitized HTML, and never leak secrets/stack traces/filesystem paths in API responses.
6. **NEVER revert or overwrite unrelated working-tree changes**: Check `git status` before broad edits and keep diffs strictly scoped to the current request.
7. **NEVER claim completion without verification**: Always run the required verification tier for the files you changed and report actual observed pass/fail results.

---

## 1. Agent Execution Protocol (Work Efficiently)

- **Read Before Editing**: Inspect target files and adjacent patterns before writing code. Do not guess exports, schemas, or helper names.
- **Batch Parallel Work**: Issue independent searches, file reads, and edits in parallel to minimize round trips.
- **Tight Feedback Loops**: While iterating, run targeted Vitest tests (`npx vitest run tests/<file>.test.ts`) first, then run the required `npm run eval:*` gate once changes settle.
- **Keep Files Small (< 350 LOC target)**: ESLint warns `max-lines` at **450** non-blank/non-comment lines. Before adding major behavior to an oversized file, extract focused hooks, subcomponents, or helper services.
- **Cross-Platform & Windows Safety**: Store portable relative filenames in SQLite (resolve via `resolveUploadFilePath()` in `src/db/index.ts`). Do not assume POSIX-only shell tools in scripts. On Windows PowerShell 5.1, use `;` with exit-code checks or `npm run` scripts rather than `&&`.
- **No Unrequested Churn**: Do not reformat untouched files, rename stable public symbols, or loosen eval thresholds (`evals/config.ts`) to make a check pass.

---

## 2. Tech Stack, Runtime & Build Constraints

- **Runtime**: Node.js `>= 24.0.0` (CI uses `24.x`), Next.js 15 App Router (`npm start` via `scripts/start-standalone.mjs`), React 19, TypeScript (`strict: true`), Tailwind CSS v4.
- **Isolated Build Dirs (`next.config.ts`)**: Dev uses `.next-dev`; production build uses `.next` — running `npm run dev` never wipes `.next`.
- **Native / Server Externals**: Keep native/server-only packages in `serverExternalPackages` (`exceljs`, `playwright-core`, `better-sqlite3`, `sqlite-vec`, `pdfjs-dist`, `unpdf`, `linkedom`, `sanitize-html`). Keep large feature client barrels listed in `experimental.optimizePackageImports`.
- **Database**: SQLite via `better-sqlite3` + Drizzle ORM (`drizzle-orm/better-sqlite3`) + FTS5 + `sqlite-vec`, stored in `PAGEWISE_DATA_DIR` (defaults to `./data`).
- **AI**: Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`), encrypted provider credentials in SQLite (`src/lib/ai/provider-key.ts`).
- **Learning & Rendering**: `ts-fsrs`, hybrid FTS5 + Vector RAG, KaTeX, Mermaid, TipTap, CodeMirror, `pdfjs-dist`/`unpdf`, `@wisdomgarden/pptx-renderer`, `docx`, `exceljs`/`@e965/xlsx`, `mammoth`.

---

## 3. Fast Codebase Navigation ("Want to change X → Go to Y")

| Domain / Need | Exact Location |
| --- | --- |
| **App Routes** | `src/app/` (`/`, `/landing`, `/library`, `/reader/[id]`, `/courses`, `/courses/[id]`, `/notes`, `/chat`, `/flashcards`, `/flashcards/review`, `/study`, `/mastery`, `/settings`) |
| **API Route Handlers** | `src/app/api/**/route.ts` (thin ~30–60 lines: Zod → feature `server.ts` → `withApiHandler`) |
| **Feature Vertical Slices (20)** | `src/features/`: `artifacts`, `bookmarks`, `chat`, `chat-extensions`, `coach`, `concepts`, `courses`, `dashboard`, `flashcards`, `landing`, `library`, `mindmap`, `notes`, `quiz`, `settings`, `standalone-chat`, `study-session`, `toc`, `vision`, `workspace` |
| **Core Plugin Sockets (12)** | `src/core/`: `ai-tasks`, `ai-tools`, `chat-engine`, `chat-extensions`, `chat-hooks`, `documents`, `web-extractors`, `studio`, `ai-pipeline`, `settings`, `shapes`, `agent-harness` |
| **DB Connection & Schemas (7)** | `src/db/index.ts`, `src/db/schema/{documents,notes,study,chat,settings,courses,concepts}.ts`, migrations in `drizzle/` |
| **Cross-Domain Contracts** | `src/contracts/{canvas,card-limits,document,learning,index}.ts` |
| **Shared API & Hooks** | `src/shared/api/{route-handler.ts,http-client.ts}`, `src/shared/` |
| **Shared UI & Viewers** | `src/components/{shared,layout,providers,viewer}/` (`RichMarkdown`, `TopNav`, `AppProvider`, PDF/MD/HTML/EPUB/PPTX/Web viewers) |
| **AI Factory, Compat & RAG** | `src/lib/ai/` (`provider-factory.ts`, `structured.ts`, `json-repair.ts`, `mermaid-repair.ts`, `retrieval/{fts,vector,hybrid,rerank,context}.ts`) |
| **File / Web Ingestion** | `src/lib/adapters/` (PDF, MD, DOCX, EPUB, HTML, PPTX, `web/`) |
| **Security Guards** | `src/lib/security/{safe-fetch,url-guard,request-guard,body-limits,media-path,client-sanitize,request-body,local-tools}.ts` |
| **i18n (`vi` & `en`)** | `src/lib/i18n/locales/{vi,en}/*.ts` merged in `src/lib/i18n/translations.ts` |
| **Learning Engines** | `src/lib/learning/` (FSRS, Cloze, Mastery, Calibration, Retention, Scaffold, Exporter, Units) |
| **Canvas Shape Library** | `src/lib/shape-library/` (`npm run shapes:validate`, `npm run shapes:compile`) |
| **Browser Extension** | `extensions/pagewise-clipper/` (excluded from ESLint/Next build; tested via `npm run test:clipper`) |
| **Unified Evals & Baselines** | `evals/{config.ts,baseline.json,history.jsonl,suites/,datasets/}` |
| **Reference Docs** | `docs/ARCHITECTURE.md`, `docs/EVAL_SYSTEM.md`, `docs/chat-plugins.vi.md`, `docs/spec.md` |

---

## 4. Mandatory Architectural & Domain Standards

### 4.1 Feature Boundaries & Dual Barrels (ESLint-Enforced)
Every feature in `src/features/<name>/` MUST use dual public barrels:
- `index.ts` (`@/features/<name>`): client-safe exports ONLY (components, hooks, `api.ts` client, types, Zod schemas).
- `server.ts` (`@/features/<name>/server`): server-only exports (`service.ts`, `prompts.ts`, tool builders, DB orchestration). Import ONLY from API routes, Server Components, and backend tests.
- Keep `src/app/api/**/route.ts` thin: validate input with Zod, call `@/features/<name>/server`, wrap with `withApiHandler` from `@/shared/api/route-handler`. Throw `ApiError(status, message, code?)` for expected client errors; never expose raw internal errors.

### 4.2 Plugin-First Extension (`src/core/`) & Scaffolding
Do NOT grow monolithic `switch` statements or god files. Plug into the matching `src/core/` socket (full details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)):
- **AI Tasks**: `aiTaskRegistry`, `aiTaskGroupRegistry` (`defineAiTask`)
- **AI Tools & Approvals**: `aiToolRegistry`, `actionApprovalRegistry`, `toolRiskRegistry`, `harnessMiddlewareRegistry`
- **Chat Surfaces & Extensions**: `chatEngineRegistry`, `toolCallRecoveryRegistry`, `slashCommandRegistry`, `mentionProviderRegistry`, `contextProviderRegistry`, `chat-hooks`
- **Documents & Web Extractors**: `documentFormatRegistry`, `documentAdapterRegistry`, `documentViewerRegistry`, `webExtractorRegistry`
- **Studio, Shapes & Settings**: `studioGeneratorRegistry`, `shapeRegistry` / `shapePackRegistry`, `settingsRegistry` / `settingsSectionRegistry`
- **AI Pipeline**: `providerHookRegistry`, `retrievalStrategyRegistry`, `rerankerRegistry`, `embeddingHookRegistry`

Use built-in generators to scaffold boilerplate cleanly:
```bash
npm run scaffold:feature -- <feature-name>
npm run scaffold:ai-task -- <group> <task-id>
npm run scaffold:tool -- <feature-name> <tool-name>
```

### 4.3 AI Task Runtime & Structured Outputs
- Always resolve provider config and prompts through `resolveAiTaskRuntime(taskId, ctx)` or `runAiTaskWithFallback(taskId, ctx, fn)` from `@/features/settings/server`.
- Pass `maxRetries: 0` to Vercel AI SDK calls — PageWise owns retries, timeouts, fallback chains, and request diagnostics.
- Pass `providerConfig` into `generateStructuredJson`, forward abort `signal`, keep ONLY generation inside retry callbacks, and persist DB writes *after* generation succeeds.
- Only pass `explicitProviderId` / `explicitModel` on manual user selection; pass both `courseId` and `documentId` when both scopes apply.
- Never mix different embedding models inside the same vector index. Never store secrets outside encrypted provider API key fields.

### 4.4 Settings Registration
- Register non-secret preferences as client-safe descriptors in `src/features/settings/modules/` and wire into `modules/index.ts` (no new SQLite tables or API endpoints required).
- Read settings via `usePreferences()` / `usePreferenceDefault()` on client and `resolveSetting()` from `@/features/settings/server` on server.

### 4.5 Database & Migrations
- Edit domain files under `src/db/schema/*.ts`, then run `npm run db:generate` to emit timestamped SQL in `drizzle/`.
- Ensure every migration is safe and non-destructive for pre-existing `data/pagewise.db` instances.
- Ensure `drizzle/` assets remain available at runtime for `npm start`.

### 4.6 Bilingual i18n (`vi` + `en`)
- Add every UI string to BOTH `src/lib/i18n/locales/vi/<ns>.ts` AND `src/lib/i18n/locales/en/<ns>.ts`.
- Each `en` locale file is type-checked against its `vi` counterpart — missing keys fail `npm run typecheck` and `eval:quick`.
- Keep LLM prompts in `prompts.ts` bilingual (`vi` / `en`).

### 4.7 Security & Zero-Regression Contracts
- **External URLs / SSRF**: Always use `src/lib/security/safe-fetch.ts` and `url-guard.ts`.
- **CSRF / Body Limits / Sanitization**: Respect `request-guard.ts`, `body-limits.ts`, `media-path.ts`, and `client-sanitize.ts`.
- **Markdown Rendering**: Always reuse `RichMarkdown` (`src/components/shared/RichMarkdown.tsx`); never configure a separate `ReactMarkdown` instance.
- **Stable Client & API Contracts**: Do not break existing `localStorage` keys (`pw_theme`, `pw_locale`, `pw_typography`, `pw_split_layout_v1`), API paths, or JSON response shapes without an explicit breaking-change plan.

---

## 5. Mandatory Verification & Unified Eval Gates

PageWise enforces quality through a 5-pillar eval harness (`evals/`, see [docs/EVAL_SYSTEM.md](docs/EVAL_SYSTEM.md)): **Engineering** (20%), **Functional/E2E** (25%), **AI/RAG/Artifact Quality** (25%), **Performance** (15%), and **UI/UX & Accessibility** (15%). A run passes ONLY when **all Hard Gates pass** and **no metric breaches `failDelta`** against `evals/baseline.json`.

### Required Command by Change Scope

| What You Changed | Mandatory Command(s) Before Finishing |
| --- | --- |
| Iterating on unit/service logic (during dev) | `npx vitest run tests/<relevant>.test.ts` |
| **Any code change (minimum mandatory gate)** | `npm run eval:quick` (~30–60s: `tsc`, `eslint` + boundaries, `vitest`, offline RAG/JSON/Mermaid/Office QA, micro-benchmarks) |
| **Routes, UI, dynamic imports, `next.config.ts`, DB schema/migrations, new features, or pre-PR** | `npm run eval:standard` (`quick` + `next build`, `smoke:local`, `test:e2e`, bundle/cold-start/TTFB, `test:ui`, `axe-core` WCAG 2A/2AA) |
| **AI prompts, retrieval, structured outputs, or pre-release** | `npm run eval:deep` (adds `smoke:office` + Live LLM when `EVAL_LLM_*` env vars are set; skips Live LLM cleanly if unset) |
| **Settings / AI Tasks / Canvas / Chat / Clipper / Shapes** | Also run the matching smoke script: `node scripts/smoke-settings.mjs`, `node scripts/smoke-ai-tasks.mjs`, `node scripts/smoke-notes-canvas.mjs`, `node scripts/smoke-chat-plugins.mjs`, `npm run smoke:office`, `npm run test:clipper`, or `npm run shapes:validate` |

### Hard Budgets to Protect (`evals/config.ts`)
- **Engineering**: `0` TS errors, `0` ESLint errors, `0` missing i18n keys, `<= 450` LOC/file target (`<= 40` soft lint warnings).
- **AI Quality (Offline)**: RAG Recall@5 `>= 0.90`, MRR `>= 0.85`, Grounded Anchor Rate `>= 0.85`; JSON repair, Mermaid sanitize, and Office QA pass rates `= 100%`.
- **Performance**: Canvas group scan `<= 15ms`, pan culling `<= 30ms`, RAG p95 `<= 80ms`, FSRS 500-review batch `<= 25ms`, `.next/static` JS `<= 16500 KB`, cold start `<= 15s`, API TTFB p95 `<= 250ms`.
- **UX & A11y**: `0` console errors, `0` page errors, `0` horizontal-overflow routes, `0` axe critical/serious violations.

### Baseline & New-Feature Eval Rules
- Never hand-edit `evals/baseline.json`; promote verified improvements intentionally with `npm run eval:baseline:update -- --tier=standard`.
- When scaffolding a new feature (`npm run scaffold:feature -- <name>`), replace the generated stub in `evals/suites/<name>.eval.ts` with real deterministic gates/metrics and register it in `evals/suites/index.ts`.
- Vitest caps `maxWorkers` (`4` local / `2` CI) due to native SQLite/PDF modules — keep tests isolated via temp `PAGEWISE_DATA_DIR` + `resetDbForTests()`.

---

## 6. Mandatory Pre-Completion Checklist

Before concluding any task, verify every applicable item:
- [ ] All changes stay inside proper feature boundaries (`index.ts` client-safe, `server.ts` server-only, `src/core/` pure).
- [ ] No new file exceeds 450 non-blank/non-comment lines unnecessarily; API routes stay thin with Zod + `withApiHandler`.
- [ ] Any DB schema change has a generated migration in `drizzle/`; any new UI text exists in both `vi` and `en` locales.
- [ ] External fetches, media paths, HTML rendering, and secrets comply with `src/lib/security/` and `RichMarkdown`.
- [ ] Unrelated working-tree files remain untouched.
- [ ] The required `npm run eval:*` tier (and domain smoke script, if applicable) ran and **PASSED** with zero regressions.
