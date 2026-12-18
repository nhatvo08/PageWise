# PageWise

PageWise is a local-first, AI-powered deep reading and active learning workspace built with Next.js 15, SQLite (FTS5 + Vector RAG), Drizzle ORM, and FSRS spaced repetition.

## Features

- **Multi-format Document Ingestion & Reader**: PDF, Markdown (`.md`), Plain Text (`.txt`), Word (`.docx`), EPUB (`.epub`), HTML / Web URL import, and PowerPoint (`.pptx`).
- **Split-Pane Study Studio**:
  - **AI Chat Tutor**: Streaming RAG chat with Standard, Socratic, Intuitive, and Exam modes, inline citations, and multi-session management.
  - **Notes & Highlights**: Markdown + KaTeX + Mermaid editor, unit citations (`[[unit:N|Label]]`), templates, AI Assist (Refine, Summarize, Feynman check, Flashcard generation), and a global Notes Hub (`/notes`).
  - **FSRS Flashcards**: Q&A and Cloze cards with `ts-fsrs` scheduling and global review queue (`/flashcards`).
  - **AI Quizzes**: MCQ & open-ended generation with Bloom's taxonomy levels, AI grading, and mistake review.
  - **Summaries & Mindmaps**: Structured study guides, glossaries, cheatsheets, and exportable Mermaid mindmaps.
  - **Study Coach**: Unit-level mastery tracking and weak-spot detection.
- **Flexible Multi-Provider AI**: Configure OpenAI, Google Gemini, Anthropic, Ollama, or any OpenAI-compatible endpoint with encrypted API keys in `/settings`.
- **Bilingual UI & Themes**: Vietnamese / English interface and Light / Dark / Sepia themes.

## Getting Started (Single Unified Command)

PageWise runs as a single local Node.js server (Next.js production server + SQLite in `./data`) with cross-platform scripts that work identically on Windows, macOS, and Linux using `npm`.

Requires Node.js 22.13 or newer.

### 1. First-time setup (or after switching OS / WSL → Windows)

```bash
npm ci
```

### 2. Run PageWise (recommended single command)

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) (or pass `--open` to launch the browser automatically: `npm start -- --open`).

How `start` works:
- **First run or after code edits**: automatically builds the optimized production bundle once and starts immediately.
- **Daily runs (no code changes)**: skips build completely and starts in ~2 seconds with full production speed (no dev compilation lag).
- **Safe & durable**: detects if PageWise is already running on the port, keeps runtime data in `./data`, and isolates `dev` artifacts in `.next-dev` so running `dev` never wipes your production `.next` build.

### 3. Active UI development (hot reload)

Only needed when actively editing code and wanting instant HMR:

```bash
npm run dev   # Turbopack, isolated in .next-dev
```

## Accounts

Open any workspace page to register or sign in. Use a unique password of 12–256 characters. The account icon in the top bar shows the current email and signs out. Sessions expire after seven days. Local accounts are in `data/accounts.db`, with separate SQLite databases and assets under `data/workspaces/<user-id>/`. Legacy files remain private at the original path. See the [operations guide](docs/vercel.md) before upgrading.

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PAGEWISE_DATABASE_URL` | unset | Managed PostgreSQL connection, required on Vercel |
| `PAGEWISE_REGISTRATION` | open | Set to `closed` to disable new accounts |
| `PAGEWISE_CLIPPER_OWNER_ID` | unset | Account UUID for token-based extension requests |
| `PAGEWISE_DATA_DIR` | `./data` | Directory for SQLite database (`pagewise.db`), `.secret`, and uploaded files |
| `PAGEWISE_SECRET` | Auto-generated in `<dataDir>/.secret` | Optional fixed encryption secret (minimum 32 characters) for stored AI provider API keys |
| `PAGEWISE_BASIC_AUTH_USER` | _(unset)_ | Optional HTTP Basic Auth username. Requires `PAGEWISE_BASIC_AUTH_PASS` and is recommended for LAN/Docker access |
| `PAGEWISE_BASIC_AUTH_PASS` | _(unset)_ | Optional HTTP Basic Auth password |
| `PAGEWISE_CLIPPER_ORIGINS` | _(empty)_ | Comma-separated CORS origins allowed to call `/api/clipper`, e.g. `chrome-extension://<extension-id>` |
| `PAGEWISE_CLIPPER_TOKEN` | _(unset)_ | Optional shared token required in `X-PageWise-Clipper-Token` for `/api/clipper` |
| `PAGEWISE_HOST` | `127.0.0.1` | Bind host for `npm start` / `npm run dev` (`0.0.0.0` for LAN access) |
| `HOSTNAME` | `127.0.0.1` (scripts) / `0.0.0.0` (Docker) | Runtime bind host used by the standalone server and Docker image |
| `PORT` | `3000` | HTTP port |
| `TZ` | System timezone | IANA timezone for study-day boundaries and exports (e.g. `Asia/Ho_Chi_Minh`; set explicitly in Docker to avoid UTC day rollover) |

## Docker Deployment (Optional)

```bash
docker compose up -d --build
```

Data is persisted in `./data` mounted to `/app/data`.

The default Compose port mapping only publishes to `127.0.0.1`. If you expose PageWise on your LAN, set `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS` (and map `3000:3000`). All API mutations also require JSON or multipart content types and same-origin browser requests.

For the bundled Web Clipper extension, configure `PAGEWISE_CLIPPER_ORIGINS=chrome-extension://<extension-id>` (find the ID at `chrome://extensions`). For token access, set both `PAGEWISE_CLIPPER_OWNER_ID` and `PAGEWISE_CLIPPER_TOKEN` and enter the token in the extension popup.

## Vercel deployment

Use Vercel and a dedicated managed PostgreSQL database per environment. No Docker service is needed. Follow [Vercel setup, release and rollback](docs/vercel.md). GitHub Actions checks every PR, deploys `staging` to preview and promotes `main` only after readiness checks. Deployments stay disabled until the repository variable `PAGEWISE_DEPLOY` is set to `true`.

## Development Scripts

```bash
npm start           # Unified smart runner: auto-build when code changes, instant start otherwise
npm start -- --open # Same as above and auto-open http://localhost:3000
npm start -- --rebuild # Force a fresh production rebuild before starting
npm run dev         # Start Next.js dev server with Turbopack (isolated in .next-dev)
npm run dev:webpack # Fallback dev server using Webpack
npm run build       # Production build
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Run Vitest suite
npm run check        # Run typecheck + lint + tests
npm run db:generate  # Generate Drizzle SQLite migrations into ./drizzle
npm run smoke:cloud  # After build, exercise the production server with disposable PostgreSQL
npm run db:cloud     # Apply PostgreSQL migrations to PAGEWISE_DATABASE_URL
npm run db:studio    # Open Drizzle Studio
```

## Architecture & Contributing

See [AGENTS.md](./AGENTS.md) for directory boundaries, feature-first conventions, migration guidelines, and anti-conflict rules for human and AI contributors.
