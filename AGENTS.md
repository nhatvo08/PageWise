# AGENTS.md — PageWise Engineering & AI Collaboration Guide

This file defines the architectural boundaries, coding standards, and verification checklist for AI coding agents and human contributors working on **PageWise**. Follow these rules to prevent merge conflicts and regressions when developing features in parallel.

## 1. Tech Stack & Runtime

- **Framework**: Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript (`strict: true`), Tailwind CSS v4.
- **Database**: SQLite via `better-sqlite3` + Drizzle ORM (`drizzle-orm/better-sqlite3`), FTS5 full-text search, stored in `PAGEWISE_DATA_DIR` (defaults to `./data`).
- **AI**: Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) with multi-provider configuration stored encrypted in SQLite.
- **Learning**: `ts-fsrs` spaced repetition, hybrid FTS5 + Vector RAG retrieval, KaTeX, Mermaid.
- **Testing**: Vitest (`tests/**/*.test.ts`).

## 2. Directory Architecture (Feature-First)

```text
drizzle/                    # Versioned SQLite migrations (managed by drizzle-kit)
src/
├── core/                   # Client-safe plugin sockets (Map registries + contracts, NO DB/fs/features/lib)
├── app/                    # Next.js routes & thin API route handlers (~30-60 lines)
│   └── api/                # Parse request (Zod) -> call feature service -> return response
├── contracts/              # Shared cross-domain TypeScript types & Zod contracts
├── db/
│   ├── index.ts            # Singleton SQLite connection + baseline-safe Drizzle migrator
│   └── schema/             # Domain-split Drizzle schema files (documents, notes, study, chat, settings)
├── features/               # Feature-First vertical slices (isolated domains)
│   └── <feature>/
│       ├── schemas.ts      # Zod request/response schemas & inferred types
│       ├── api.ts          # Client-side typed API wrappers (uses @/shared/api/http-client)
│       ├── prompts.ts      # Bilingual (vi/en) LLM prompt builders
│       ├── service.ts      # Server-side business logic & DB orchestration
│       ├── hooks/          # Feature-specific React hooks
│       ├── components/     # Focused UI components (~150-350 lines each)
│       └── index.ts        # Public barrel export (ONLY entry point for other features)
├── shared/
│   └── api/                # withApiHandler, ApiError, apiFetch
├── components/
│   ├── shared/             # Cross-feature UI primitives (e.g. RichMarkdown)
│   ├── layout/             # TopNav, SplitPaneWorkspace shell
│   ├── providers/          # AppProvider (theme, locale, typography)
│   └── viewer/             # Document viewers (PDF, Markdown, HTML, EPUB, PPTX)
└── lib/
    ├── adapters/           # File ingestion parsers (PDF, MD, DOCX, EPUB, HTML, PPTX)
    ├── ai/                 # Provider factory, structured JSON repair, retrieval/{fts,vector,hybrid,context}
    ├── i18n/               # Namespace-split locales/{vi,en}/*.ts merged in translations.ts
    └── learning/           # FSRS, Cloze, Mastery, Exporter, Units, Note templates
```

## 3. Anti-Conflict Rules for AI Agents

1. **Respect Feature Boundaries (Enforced by ESLint)**:
   - Place all code for a domain inside `src/features/<feature>/`.
   - Use **dual public barrels** to prevent Next.js client/server bundling leaks:
     - `@/features/<feature>` (`index.ts`) — client-safe exports (components, hooks, client API, types, Zod schemas). NEVER import `@/db` or Node `fs` here.
     - `@/features/<feature>/server` (`server.ts`) — server-only exports (`service.ts`, `prompts.ts`, schemas). Import only from API route handlers, Server Components, and backend tests.
   - Never import deep internal paths (`@/features/<feature>/components/...`, `/service`, `/hooks/...`) from outside the feature.
2. **Keep Files Small & Single-Responsibility**:
   - Target **< 350 lines** per component or service file (ESLint warns `max-lines` at **450** non-blank/non-comment lines). Split large UI into subcomponents + hooks before adding major new behavior.
   - Keep `src/app/api/**/route.ts` thin (~30-60 lines): validate input, call the feature's `service.ts`, and wrap with `withApiHandler`.
   - Use **`src/core/` plugin sockets** (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) when adding AI tools, approval actions, slash commands, @mentions, context providers, document formats/viewers, studio generators, or provider/RAG hooks.
   - Scaffold new modules cleanly with `npm run scaffold:feature -- <name>` or `npm run scaffold:tool -- <feature> <tool-name>`.
3. **Database Changes (Single Source of Truth)**:
   - NEVER hand-edit raw `CREATE TABLE` SQL in `src/db/index.ts`.
   - Edit the appropriate file in `src/db/schema/*.ts`, then run `npm run db:generate` to generate a new timestamped migration in `drizzle/`.
   - Ensure migrations remain safe for existing SQLite databases (`data/pagewise.db`).
4. **i18n Changes**:
   - Add translations to the feature's namespace file under `src/lib/i18n/locales/vi/<ns>.ts` AND `src/lib/i18n/locales/en/<ns>.ts`.
   - Every `en` namespace file is type-checked against its `vi` counterpart so missing keys fail `npm run typecheck`.
5. **Zero UX / Contract Regressions**:
   - Do not change existing `localStorage` keys (`pw_theme`, `pw_locale`, `pw_typography`, `pw_split_layout_v1`), API URL paths, or response JSON shapes without an explicit breaking-change plan.
   - Reuse `RichMarkdown` (`src/components/shared/RichMarkdown.tsx`) instead of configuring a new `ReactMarkdown` instance.
   - Keep `Dockerfile` and `next.config.ts` aligned whenever runtime assets (like `drizzle/` migrations) are added.

## 4. Mandatory Verification Before Finishing a Task

Always run:

```bash
npm run check
```

(`npm run check` runs `tsc --noEmit`, `eslint`, and `vitest run`).

When modifying routes, dynamic imports, Next.js config, DB initialization, or large refactors, also run:

```bash
npm run build
```

For DB or service logic tests, always isolate state using `PAGEWISE_DATA_DIR` pointing to a temp directory and call `resetDbForTests()` in `beforeEach` / `afterEach` (never touch `./data/pagewise.db`).
