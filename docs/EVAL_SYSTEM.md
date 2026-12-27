# PageWise Unified Evaluation System

PageWise uses a single, metric-driven evaluation harness (`evals/`) to verify product quality after every code change, feature addition, or release — replacing ad-hoc checks and subjective judgement with reproducible numbers, hard gates, and tracked baselines.

## 1. The 5 Quality Pillars

| Pillar (`pillarId`) | Weight | What It Measures |
| :--- | :---: | :--- |
| **Engineering & Architecture** (`engineering`) | 20% | `tsc --noEmit`, ESLint errors/warnings, feature & core import boundaries, Vitest unit/integration suite, file size health (>450 LOC), i18n `vi`/`en` parity, plus **Codebase Cleanliness & Anti-Bloat Audit** (`codebase-audit`: dead files, unused exports, code duplication, runtime circular dependencies, function complexity, bloated API routes, `any`/`@ts-*` escape hatches, unused npm deps) |
| **Functional & E2E Reliability** (`functional`) | 25% | Production `next build`, isolated SQLite/API/Clipper/Upload/Reader/XLSX smoke (`smoke:local`), Playwright end-to-end user journeys (`test:e2e`), Office Studio smoke (`smoke:office` in `deep`) |
| **AI, RAG & Artifact Quality** (`ai_quality`) | 25% | **Offline (Quick)**: Bilingual RAG Recall@5, MRR, Grounded Citation Anchor Rate, Negative Abstention, LLM JSON repair, Mermaid sanitizer, Office QA (`xlsx`/`pptx`/`docx`). **Live LLM (Deep)**: Bilingual golden cases via Vercel AI SDK + LLM-as-a-Judge rubric |
| **Performance & Budgets** (`performance`) | 15% | **Micro (Quick)**: Notes Canvas 2k-node group scan & 120-frame pan culling, RAG query p95 latency, FSRS 500-review batch. **Runtime (Standard)**: `.next/static` JS/CSS footprint, production cold-start time, local API TTFB p95 |
| **UI/UX & Accessibility** (`ux_a11y`) | 15% | Responsive UI interaction regressions (`test:ui`), 0 console/page errors, 0 horizontal overflow (desktop/mobile/tablet), and automated `axe-core` WCAG 2.0/2.1 A+AA audits across core routes |

## 2. Execution Tiers & Commands

| Command | Tier | Typical Runtime | Suites Executed | When to Run |
| :--- | :--- | :--- | :--- | :--- |
| `npm run eval:quick` | `quick` | ~30–60s | `engineering-health`, `codebase-audit`, `ai-quality-offline`, `learning-efficacy`, `performance-micro` | After every code change |
| `npm run eval:codebase` | `quick` (single suite) | ~10s | `codebase-audit` (writes `.eval-results/codebase-audit.md` hotspot report) | Auditing / pruning AI-induced code bloat |
| `npm run eval:standard` | `standard` | ~2–5m | Everything in `quick` + `functional-e2e`, `performance-runtime`, `ux-a11y` | Route/UI/DB/build changes, new features, PRs, CI |
| `npm run eval:deep` | `deep` | ~4–8m | Everything in `standard` + `ai-live-llm`, expanded viewport matrix, `smoke:office` | Prompt/model changes, pre-release |

### Utility Commands

```bash
# Run a specific pillar or suite only
npm run eval -- --tier=quick --pillar=ai_quality,performance --verbose
npm run eval -- --tier=quick --suite=codebase-audit --verbose

# Output raw JSON report to stdout
npm run eval -- --tier=quick --json

# Compare latest run against evals/baseline.json
npm run eval:compare -- --tier=standard

# List all registered eval suites
npm run eval -- list

# Intentionally promote a passing run to evals/baseline.json + append evals/history.jsonl
npm run eval:baseline:update -- --tier=standard
```

## 3. Decision Model: Hard Gates + Baseline Deltas + Scores

A run is **PASS** if and only if:
1. **Every Hard Gate passes** across all active suites. A high numeric score can never mask a failing hard gate.
2. **No metric breaches its `failDelta`** regression threshold compared to `evals/baseline.json`.

Soft gates and `warnDelta` breaches are surfaced clearly in CLI and Markdown reports without blocking, while still penalizing the pillar's 0–100 health score so gradual technical debt remains visible.

All central thresholds and budgets live in [`evals/config.ts`](../evals/config.ts).

## 4. Baselines, History & Reports

- **Committed in Git**:
  - `evals/baseline.json` — authoritative baseline metrics and pillar scores.
  - `evals/history.jsonl` — compact append-only trend log updated when baselines are promoted.
- **Generated per Run (gitignored in `.eval-results/`)**:
  - `.eval-results/latest-<tier>.json` — full structured report for scripts & AI agents.
  - `.eval-results/latest-<tier>.md` — GitHub-Flavored Markdown scorecard.
  - `.eval-results/runs/<timestamp>-<tier>.json` — archived run snapshot.
- **GitHub Actions CI**:
  - Runs `npm run eval:standard` on every PR and push to `main`/`staging`.
  - Appends the Markdown scorecard directly to `$GITHUB_STEP_SUMMARY` and uploads `.eval-results/` as an artifact.

## 5. Running Live LLM Evals (Deep Tier)

Live LLM evaluation (`evals/suites/ai-live-llm.ts`) reuses PageWise's Vercel AI SDK providers and skips cleanly if credentials are absent.

```bash
# Example with Google Gemini (or openai / anthropic / openai-compatible)
EVAL_LLM_PROVIDER=google \
EVAL_LLM_MODEL=gemini-2.5-flash \
EVAL_LLM_API_KEY=... \
EVAL_JUDGE_MODEL=gemini-2.5-pro \
EVAL_MAX_TOKENS=40000 \
npm run eval:deep -- --pillar=ai_quality --verbose
```

Environment variables:
- `EVAL_LLM_PROVIDER`: `openai` | `google` | `anthropic` | `openai-compatible`
- `EVAL_LLM_MODEL`: candidate model ID
- `EVAL_LLM_API_KEY`: provider API key (optional for local `openai-compatible`)
- `EVAL_LLM_BASE_URL`: optional custom endpoint URL
- `EVAL_JUDGE_PROVIDER` / `EVAL_JUDGE_MODEL` / `EVAL_JUDGE_API_KEY` / `EVAL_JUDGE_BASE_URL`: optional independent judge model (defaults to candidate model)
- `EVAL_DISABLE_JUDGE=1`: run deterministic assertions only (no LLM-as-a-Judge calls)
- `EVAL_MAX_TOKENS`: cumulative token budget cap (default `40000`)

## 6. Extending the Eval System for New Features

1. Run `npm run scaffold:feature -- <feature-name>` — it automatically creates `evals/suites/<feature-name>.eval.ts`.
2. Replace the stub with real deterministic gates & metrics (isolated with temp `PAGEWISE_DATA_DIR` if touching SQLite).
3. Register the suite in [`evals/suites/index.ts`](../evals/suites/index.ts).
4. Run `npm run eval:quick` (or `eval:standard`) and promote the updated baseline with `npm run eval:baseline:update`.
