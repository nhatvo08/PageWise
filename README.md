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

## Getting Started (Local Development)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` | `./data` | Directory for SQLite database (`pagewise.db`), `.secret`, and uploaded files |
| `PAGEWISE_SECRET` | Auto-generated in `<dataDir>/.secret` | Optional fixed encryption secret for stored AI provider API keys |

## Docker Deployment

```bash
docker compose up -d --build
```

Data is persisted in `./data` mounted to `/app/data`.

## Development Scripts

```bash
npm run dev          # Start Next.js dev server (Turbopack)
npm run build        # Production build (standalone)
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Run Vitest suite
npm run check        # Run typecheck + lint + tests
npm run db:generate  # Generate Drizzle SQLite migrations into ./drizzle
npm run db:studio    # Open Drizzle Studio
```

## Architecture & Contributing

See [AGENTS.md](./AGENTS.md) for directory boundaries, feature-first conventions, migration guidelines, and anti-conflict rules for human and AI contributors.
