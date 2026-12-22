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

Requires Node.js 24 or newer.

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

## Importing pages that use JavaScript

In Library or the course source dialog, **Automatic** reads the original HTML first. If an empty page, loading message or lone title includes scripts, PageWise retries in a fresh headless browser. Choose **Run JavaScript** when the original page contains only part of an article. **Static HTML only** skips the browser. Direct files and pasted text skip the browser renderer.

### Study a YouTube video

Paste a single video URL in Library or the course source dialog. **Automatic** tries public caption tracks first. If YouTube lists captions but returns empty data, PageWise tries the public Show transcript panel in an isolated browser when available. This uses a separate allowlist for YouTube scripts, styles and transcript requests, with a 35-second timeout. It does not download video or use a signed-in session.

If neither yields dialogue, Automatic sends the canonical public video URL to the configured Google Gemini Vision model for speech transcription. API fees may apply. Choose **Captions or chapters** to avoid AI transcription. If no compatible model is configured, Automatic can still import public chapters when available. A chapter outline contains titles only.

- **YouTube captions** requires a transcript and optionally selects Vietnamese or English.
- **Transcribe audio** skips the captions and transcribes speech in the original language. Configure a Google Gemini model as the default Vision provider. A known video duration and support for YouTube video intervals are required.
- **Paste transcript or choose file** accepts a timestamped copy from Show transcript, SRT, WebVTT or TXT.
- **Gemini · Speech and visuals** creates a separate type of lesson with AI notes on concepts, slides and demonstrations.

The interactive importer processes up to 120 clips of at most three minutes each, adjusted to the model output limit. A failed or cancelled transcription can resume by importing again with the same settings in the same tab. Completed clips stay in memory until the lesson is saved or the page is reloaded. All intervals must complete before the lesson is saved. Speech recognition may miss words or misplace timestamps. Check important details against the recording.

Click a timestamp to start the embedded player. Follow along, loop a section, or pause between sections. In **Self-check**, explain the concept before revealing the source. Revise your answer and open it in the flashcard editor. Chapter-only imports can be reimported from the reader as a new document.

### Browser setup

Run `npm run browser:install` once to install the matching Chromium headless shell for the account running PageWise. On Linux, install its system dependencies with `npx playwright-core install --with-deps chromium --only-shell`. Windows can also use an installed Microsoft Edge. Set `PAGEWISE_CHROMIUM_PATH` to select a trusted local Chromium executable or `PAGEWISE_URL_RENDER=0` to disable browser rendering on the server.

For web articles, the browser runs for up to 20 seconds after the initial download. It scrolls a few times and waits for the article to settle. PageWise only fetches public GET resources through its URL checks, with no saved sign-in session. Pages requiring a login, CAPTCHA, POST requests or interaction may remain unavailable. Paste text you have permission to use with the source URL in Library.

## Accounts

Sign in at /login. Sessions last 7 days or 30 days with Remember me. Manage your profile, password, Google account and devices in Settings. Local accounts live in data/accounts.db with private files in data/workspaces/<user-id>/.

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PAGEWISE_DATABASE_URL` | unset | Optional PostgreSQL workspace snapshots. Use sslmode=verify-full for remote hosts. |
| `PAGEWISE_REGISTRATION` | open | Initial mode (open, invite, closed). |
| `PAGEWISE_CLIPPER_OWNER_ID` | unset | Account UUID for token-based extension requests |
| `PAGEWISE_DATA_DIR` | `./data` | Directory for SQLite database (`pagewise.db`), `.secret`, and uploaded files |
| `PAGEWISE_SECRET` | Auto-generated in `<dataDir>/.secret` | Optional fixed encryption secret (minimum 32 characters) for stored AI provider API keys |
| `PAGEWISE_BASIC_AUTH_USER` | _(unset)_ | Optional HTTP Basic Auth username. Requires `PAGEWISE_BASIC_AUTH_PASS` and is recommended for LAN access |
| `PAGEWISE_BASIC_AUTH_PASS` | _(unset)_ | Optional HTTP Basic Auth password |
| `PAGEWISE_CLIPPER_ORIGINS` | _(empty)_ | Comma-separated CORS origins allowed to call `/api/clipper`, e.g. `chrome-extension://<extension-id>` |
| `PAGEWISE_CLIPPER_TOKEN` | _(unset)_ | Optional shared token required in `X-PageWise-Clipper-Token` for `/api/clipper` |
| `PAGEWISE_HOST` | `127.0.0.1` | Bind host for `npm start` / `npm run dev` (`0.0.0.0` for LAN access) |
| `PORT` | `3000` | HTTP port |
| `TZ` | System timezone | IANA timezone for study-day boundaries and exports (e.g. `Asia/Ho_Chi_Minh`) |

If you expose PageWise on your LAN, set `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS`. All API mutations also require JSON or multipart content types and same-origin browser requests.

For the bundled Web Clipper extension, configure `PAGEWISE_CLIPPER_ORIGINS=chrome-extension://<extension-id>` (find the ID at `chrome://extensions`). For token access, set both `PAGEWISE_CLIPPER_OWNER_ID` and `PAGEWISE_CLIPPER_TOKEN` and enter the token in the extension popup.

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
npm run smoke:local  # After build, check sign-up, access and XLSX export with temporary SQLite
npm run smoke:cloud  # After build, exercise the production server with disposable PostgreSQL
npm run db:cloud     # Apply PostgreSQL migrations to PAGEWISE_DATABASE_URL
npm run db:studio    # Open Drizzle Studio
```

## Architecture & Contributing

See [AGENTS.md](./AGENTS.md) for directory boundaries, feature-first conventions, migration guidelines, and anti-conflict rules for human and AI contributors.
