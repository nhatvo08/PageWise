# PageWise

PageWise is a local-first, AI-powered deep reading and active learning workspace built with Next.js 15, SQLite (FTS5 + Vector RAG), Drizzle ORM, and FSRS spaced repetition.

## Features

- **Multi-format Document Ingestion & Reader**: PDF, Markdown (`.md`), Plain Text (`.txt`), Word (`.docx`), EPUB (`.epub`), HTML / Web URL import, and PowerPoint (`.pptx`).
  - PowerPoint opens in **Original** view. PageWise reads the saved PPTX locally in your browser and scales each slide to fit the reader. The original file is also used for previously imported presentations.
  - Switch to **Text** for highlighting, reading extracted content or analyzing individual images. Search automatically shows this view. New imports include cached chart labels and values in the text index. Existing indexes stay unchanged.
  - Embedded fonts and locally available fonts are used when possible. Missing glyphs, advanced charts and SmartArt may differ from PowerPoint. External resources are skipped. If the original file cannot be loaded, the indexed text remains available.
- **Split-Pane Study Studio**:
  - **AI Chat Tutor**: Streaming RAG chat with Standard, Socratic, Intuitive, and Exam modes, inline citations, and multi-session management.
  - **Notes & Highlights**: Markdown + KaTeX + Mermaid editor, unit citations (`[[unit:N|Label]]`), templates, AI Assist (Refine, Summarize, Feynman check, Flashcard generation), and a global Notes Hub (`/notes`).
  - **FSRS Flashcards**: Q&A and Cloze cards with `ts-fsrs` scheduling and global review queue (`/flashcards`).
  - **AI Quizzes**: MCQ & open-ended generation with Bloom's taxonomy levels, AI grading, and mistake review.
  - **Summaries & Mindmaps**: Structured study guides, glossaries, cheatsheets, and exportable Mermaid mindmaps.
  - **Study Coach**: Unit-level mastery tracking and weak-spot detection.
- **Flexible Multi-Provider AI**: Configure OpenAI, Google Gemini, Anthropic, Ollama, or any OpenAI-compatible endpoint with encrypted API keys in `/settings`.
- **Bilingual UI & Themes**: Vietnamese / English interface and Light / Dark / Sepia themes.

## Run locally

### Option 1: One-step launcher (recommended for any machine)

Clone the repository or extract its GitHub ZIP, then run the launcher for your OS:

- **Windows**: Double-click `start.bat` (or run `.\start.bat` in PowerShell/CMD)
- **macOS**: Double-click `start.command` (or run `./start.sh` in Terminal)
- **Linux**: Run `./start.sh`

If your machine does not have a compatible **Node.js 24 LTS** (or has an odd non-LTS release that lacks native `better-sqlite3` binaries), the launcher automatically downloads a local portable Node 24 LTS runtime into `.pagewise/runtime/node-v24/` (verified by SHA-256), installs dependencies, builds PageWise, and opens your browser automatically.

### Option 2: Terminal (`npm start`)

If you already have **Node.js 24 LTS** (or newer LTS) installed, open a terminal in the folder containing `package.json` and run:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000) or use `npm start -- --open`. PageWise opens directly into your personal workspace. No registration, external database, environment file or AI key is required to read local documents and take notes. Configure a provider in Settings when you want AI features.

**Cách chạy nhanh** — Tải mã nguồn về máy rồi chạy trực tiếp `start.bat` (Windows) hoặc `./start.sh` / `start.command` (macOS/Linux). Nếu máy chưa cài Node.js 24 LTS (hoặc dùng bản Node không tương thích), script sẽ tự động tải Node 24 LTS portable cục bộ, cài đặt thư viện, build và tự mở trình duyệt. Lần đầu cần Internet; từ lần sau khởi động rất nhanh. Nếu gặp bất kỳ lỗi cài đặt nào, hãy chạy `npm run doctor` (hoặc `npm run doctor -- --fix`) để kiểm tra và khắc phục.

- On first launch, npm installs the locked packages (including build tools) with automatic retries, then Next.js creates an optimized production build with worker/memory limits automatically tuned to your machine's RAM and CPU. Fonts and the PDF worker are served locally.
- On later launches the runner reuses installed dependencies and the build. After `git pull`, run the same command. A changed lockfile, platform, or Node ABI triggers a fresh `npm ci`. Source changes trigger a rebuild.
- If port `3000` is occupied by another app (and `PORT` is not explicitly set), PageWise automatically picks the next free port (`3001`–`3020`) and prints the URL.
- Stop the server with Ctrl+C before updating. For development, run `npm ci` then `npm run dev`. Development assets live in `.next-dev`, separate from production.
- GitHub hosts the source. The Node.js server and SQLite run on your own computer. GitHub Pages cannot run the server.

### Troubleshooting installation (`npm run doctor`)

If installation fails on a new machine, run:

```sh
npm run doctor
npm run doctor -- --fix
```

`doctor` checks Node.js LTS compatibility, npm, project path hygiene, locked dependencies, `better-sqlite3` native binary loading, `sqlite-vec`, PDF worker sync, data directory permissions, system RAM/build profile, and optional browser availability.

- **Native addon / `better-sqlite3` / `node-gyp` error**: Usually caused by an odd Node.js version (e.g. v23/v25) without prebuilt binaries. Use `start.bat` / `./start.sh` (or set `PAGEWISE_USE_PORTABLE_NODE=1`) to run with portable Node 24 LTS.
- **Out of memory during first build**: PageWise auto-tunes heap & workers, or you can force single-worker build with `PAGEWISE_BUILD_CPUS=1 npm start -- --rebuild`.
- **Windows path / antivirus file lock**: Place the repo in a short path without special characters (e.g. `C:\pagewise`) and close other terminals/editors using `node_modules` before retrying.

## Local data and upgrades

PageWise creates `data/pagewise.db` on first use. Stop PageWise and back up the **entire data directory** before upgrading or moving to another machine. Keep uploads, note assets, course audio and `.secret` together. If you set `PAGEWISE_SECRET`, reuse the same value. Keep all of this out of Git. Use a path outside the repository for custom data locations.

Older local versions may have saved libraries in `data/workspaces/<id>/`. If exactly one library exists there and there is no root database, the launcher reuses it in place. Otherwise the default is `./data`. When multiple locations exist the terminal lists the older directories. To open one, stop the server, set `PAGEWISE_DATA_DIR` to its directory and restart. For example, replace `<id>` with the actual folder name.

```powershell
$env:PAGEWISE_DATA_DIR = "data/workspaces/<id>"
npm start
```

```sh
PAGEWISE_DATA_DIR="data/workspaces/<id>" npm start
```

**Compatibility** — This release removes the account pages, `/api/auth/*`, PostgreSQL snapshots and the cloud-only `/api/documents/parts` endpoint. Local uploads still use `POST /api/documents` with a multipart file. Existing directories and `accounts.db` are left on disk. Nothing is merged or downloaded from PostgreSQL. If you used remote storage, export your data from the previous release before switching.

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

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` | `./data` | Directory for SQLite database (`pagewise.db`), `.secret`, and uploaded files |
| `PAGEWISE_SECRET` | Auto-generated in `<dataDir>/.secret` | Optional fixed encryption secret (minimum 32 characters) for stored AI provider API keys |
| `PAGEWISE_BASIC_AUTH_USER` | _(unset)_ | Optional HTTP Basic Auth username. Requires `PAGEWISE_BASIC_AUTH_PASS` and is required for LAN access |
| `PAGEWISE_BASIC_AUTH_PASS` | _(unset)_ | Optional HTTP Basic Auth password |
| `PAGEWISE_CLIPPER_ORIGINS` | _(empty)_ | Comma-separated CORS origins allowed to call `/api/clipper`, e.g. `chrome-extension://<extension-id>` |
| `PAGEWISE_CLIPPER_TOKEN` | _(unset)_ | Optional shared token required in `X-PageWise-Clipper-Token` for `/api/clipper` |
| `PAGEWISE_HOST` | `127.0.0.1` | Bind host for `npm start` / `npm run dev` (`0.0.0.0` for LAN access) |
| `PORT` | `3000` | HTTP port |
| `TZ` | System timezone | IANA timezone for study-day boundaries and exports (e.g. `Asia/Ho_Chi_Minh`) |

Keep the default loopback address for personal use. Anyone who can reach an unprotected instance can read and modify the entire library. For a trusted LAN, set `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS` before changing the bind address. Avoid exposing this local server to the public internet.

For the bundled Web Clipper extension, configure `PAGEWISE_CLIPPER_ORIGINS=chrome-extension://<extension-id>` (find the ID at `chrome://extensions`). For token access, set `PAGEWISE_CLIPPER_TOKEN` and enter the token in the extension popup.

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
npm run doctor       # Diagnose environment & native module health (--fix to auto-repair)
npm run db:generate  # Generate Drizzle SQLite migrations into ./drizzle
npm run smoke:local  # After build, check local access, notes, reader, clipper and XLSX export
npm run db:studio    # Open Drizzle Studio
```

## Architecture & Contributing

See [AGENTS.md](./AGENTS.md) for directory boundaries, feature-first conventions, migration guidelines, and anti-conflict rules for human and AI contributors.
