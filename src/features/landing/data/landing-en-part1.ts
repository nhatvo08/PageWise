import type { LandingCopy } from "./landing-types";

export const LANDING_EN_PART1: Pick<
  LandingCopy,
  "nav" | "hero" | "appMap" | "pillars"
> = {
  nav: {
    brandSub: "Local-First · 5 Pillars",
    openWorkspace: "Open Workspace",
    themeLabel: "Appearance",
    langToggleAria: "EN — Switch to Vietnamese",
    chapters: [
      { id: "overview", label: "Overview" },
      { id: "map", label: "Atlas" },
      { id: "pillars", label: "5 Pillars" },
      { id: "handbook", label: "Handbook" },
      { id: "commands", label: "Commands" },
      { id: "quickstart", label: "Setup" },
      { id: "faq", label: "FAQ" },
    ],
  },
  hero: {
    badge: "Local-First · 20-Year 5 Pillars · Hybrid RAG · FSRS · Code Sandbox",
    titleStart: "Turn every page into ",
    titleEmphasis: "living knowledge",
    titleEnd: " — owned for life with an AI tutor",
    subtitle:
      "PageWise unifies multi-format deep reading, Fading Scaffold study sessions, a 5-pillar Mastery hub, Office-grade Artifact Studio, Code Sandbox, and the open pwkb-v1 bundle — running 100% privately on your machine.",
    primaryCta: "Enter Workspace",
    secondaryCta: "Read the Handbook",
    formatsLabel: "Native formats & open standards:",
    trustPoints: [
      "100% local SQLite + open pwkb-v1 bundles",
      "No account required · works offline & 0-AI",
      "local_only hard Cloud-AI lock · Ollama ready",
    ],
    previewTabs: [
      { id: "studio", label: "Deep Reader & AI Tutor", badge: "Split-Pane" },
      { id: "study", label: "Study Session & FSRS", badge: "/study" },
      { id: "mastery", label: "5-Pillar Mastery", badge: "/mastery" },
      { id: "artifacts", label: "Artifact Studio", badge: "Office" },
      { id: "sandbox", label: "Code Sandbox", badge: "Py / JS / SQL" },
      { id: "notes", label: "Notes & Canvas", badge: "FTS5 · .drawio" },
    ],
  },
  appMap: {
    eyebrow: "Project Atlas & 5-Minute Tour",
    title: "Explore all 2 navigation modes & 13 screens of PageWise",
    subtitle:
      "Switch smoothly between calm Study Mode for daily recall and full Workspace Mode for writing, diagramming, Office creation, and code execution.",
    modesTitle: "Two focused workspace modes",
    studyModeTitle: "Study Mode (Distraction-Free Learning)",
    studyModeDesc:
      "Surfaces the 5 daily learning anchors right in your primary bar: Today's plan, unified study sessions, mastery diagnostics, courses, and library.",
    studyModeRoutes: ["/", "/study", "/mastery", "/courses", "/library"],
    workspaceModeTitle: "Workspace Mode (Full Research & Creation)",
    workspaceModeDesc:
      "Unlocks the Notes Canvas vault, FSRS flashcard decks, standalone AI Chat with Artifact Studio & Code Sandbox, and deep system sovereignty controls.",
    workspaceModeRoutes: ["/notes", "/flashcards", "/chat", "/reader/[id]", "/settings"],
    filterLabels: {
      all: "All Areas",
      study: "Core Learning",
      create: "Creation & AI",
      system: "Sovereignty & System",
    },
    routes: [
      {
        route: "/",
        title: "Today Dashboard & Daily Plan",
        category: "study",
        modeBadge: "Study",
        summary:
          "Auto-builds a 5–30 minute daily plan combining due FSRS cards, weak concepts, active chapters, and your Cognitive Independence Index.",
        highlights: ["12-week heatmap", "Exam countdowns", "7-day retention rate"],
        ctaLabel: "Open Dashboard",
      },
      {
        route: "/study",
        title: "Unified Study Session (Fading Scaffold)",
        category: "study",
        modeBadge: "Study",
        summary:
          "Focused recall flow fading support from L4 → L1 while capturing pre-answer confidence to calibrate κ and catch illusions of competence.",
        highlights: ["L4 → L1 scaffolding", "κ confidence rating", "Evidence ledger"],
        ctaLabel: "Start Study Session",
      },
      {
        route: "/mastery",
        title: "Mastery Hub & 5 Sustainability Pillars",
        category: "study",
        modeBadge: "5 Tabs",
        summary:
          "Five deep tabs: Concept Map, Longitudinal Learner Diagnostics, Personal Intellectual Memory, Epistemic Partner, and Bloom 5–7 Efficacy Lab.",
        highlights: ["Graph-Bayesian P(know)", "Epistemic Partner", "N-of-1 Lab"],
        ctaLabel: "Open Mastery Hub",
      },
      {
        route: "/library",
        title: "Multi-Format Library & YouTube Ingest",
        category: "study",
        modeBadge: "Ingest",
        summary:
          "Import PDF (+OCR), EPUB, PPTX, DOCX, Markdown, JS-rendered web articles via headless browser, and timestamped YouTube study lessons.",
        highlights: ["7+ native formats", "Web JS Render", "YouTube Study Mode"],
        ctaLabel: "Open Library",
      },
      {
        route: "/reader/[id]",
        title: "Deep Reader & Study Studio",
        category: "study",
        modeBadge: "Split-Pane",
        summary:
          "Read alongside a 4-mode AI tutor with clickable [[unit:N]] citations, side-by-side notes, Feynman self-checks, quizzes, and Mermaid mindmaps.",
        highlights: ["4 tutor modes", "Cross-book lookup", "PPTX Original/Text"],
        ctaLabel: "Pick a Book in Library",
      },
      {
        route: "/courses",
        title: "Courses & Cross-Doc RAG",
        category: "study",
        modeBadge: "Multi-Source",
        summary:
          "Group textbooks, lecture slides, papers, and videos into one course for cross-source Q&A, contradiction checks, exams, and Deep Research.",
        highlights: ["/compare & /contradictions", "Chat branching", "Action Card approvals"],
        ctaLabel: "Open Courses",
      },
      {
        route: "/chat",
        title: "AI Chat, Artifact Studio & Sandbox",
        category: "create",
        modeBadge: "Studio + IDE",
        summary:
          "Create and live-edit DOCX/XLSX/PPTX files with Ribbon controls, run Python/JS/SQL inside Sandbox IDE/Notebook, and install MCP plugins.",
        highlights: ["Office QA + Diff", "Pyodide & Local Python", "Extension Studio"],
        ctaLabel: "Open AI Chat",
      },
      {
        route: "/notes",
        title: "Notes Vault & Infinite Canvas",
        category: "create",
        modeBadge: "Vault + Graph",
        summary:
          "Author Markdown with KaTeX & Mermaid, link exact passages via [[wikilink#^block-id]], run FTS5 queries, and export/import .drawio diagrams.",
        highlights: ["Block-level links", "Transclude ![[Note#^id]]", ".drawio Canvas sync"],
        ctaLabel: "Open Notes Vault",
      },
      {
        route: "/flashcards",
        title: "FSRS Flashcards & Spaced Review",
        category: "create",
        modeBadge: "ts-fsrs",
        summary:
          "Manage Q&A, Cloze, and Image Occlusion decks scheduled with ts-fsrs; export cleanly to Anki (.apkg) or review on mobile via LAN PWA.",
        highlights: ["Q&A · Cloze · Occlusion", "Anki .apkg export", "Mobile LAN PWA"],
        ctaLabel: "Open Flashcards",
      },
      {
        route: "/settings",
        title: "AI Providers, Sovereignty & Diagnostics",
        category: "system",
        modeBadge: "Sovereignty",
        summary:
          "Configure cloud/local AI providers, export/verify pwkb-v1 bundles (SHA-256), lock local_only privacy boundaries, run Cascade Purge & Web Clipper.",
        highlights: ["pwkb-v1 bundles", "local_only guard", "Encrypted data/.secret"],
        ctaLabel: "Open Settings",
      },
    ],
    firstRunTitle: "Get up and running in your first 5 minutes",
    firstRunSubtitle:
      "No accounts, no cloud setup, and no API key required to begin—follow these 5 quick steps right after launching PageWise.",
    firstRunSteps: [
      {
        step: "01",
        title: "Pick your reading theme & language",
        desc: "Toggle Light / Dark / Sepia and EN / VI in the header; press Ctrl+K (or ⌘+K) anywhere to jump across documents, commands, and views.",
      },
      {
        step: "02",
        title: "Connect an AI provider — or run 0-AI",
        desc: "Open /settings to add Gemini, OpenAI, Anthropic, or apply the 1-click Local AI preset for Ollama/LM Studio—or skip AI entirely.",
      },
      {
        step: "03",
        title: "Import your first source into Library",
        desc: "Drop a PDF, EPUB, DOCX, PPTX, paste a JS-heavy web article URL, or add a YouTube lecture in /library for instant FTS5 + Vector indexing.",
      },
      {
        step: "04",
        title: "Read deeply, link notes & seed concepts",
        desc: "Highlight passages to ask the grounded AI tutor with [[unit:N]] citations, save linked notes, and seed your concept map from TOC (0 tokens).",
      },
      {
        step: "05",
        title: "Build a 5–30 min daily mastery loop",
        desc: "Use / and /study for Fading Scaffold recall, inspect gaps in /mastery, and export an open pwkb-v1 archive periodically.",
      },
    ],
  },
  pillars: {
    eyebrow: "20-Year Sustainability Architecture",
    title: "5 Pillars that turn PageWise into lifelong knowledge infrastructure",
    subtitle:
      "Built beyond short-term study hacks: every pillar is live in the codebase, engineered for true comprehension, independent reasoning, and permanent data ownership.",
    quote:
      "“Use AI to strengthen human reasoning rather than breed dependency — and guarantee your knowledge remains readable 20 years from now even if the app disappears.”",
    items: [
      {
        number: "01",
        code: "PERSONAL MEMORY",
        title: "Personal Intellectual Memory",
        tagline: "Track your evolving beliefs, acquisition contexts, and self-corrections across years",
        desc: "Go beyond static notes: record personal Knowledge Claims with stance and confidence. Whenever you refine, correct, or reverse a belief, the before/after state and triggering evidence are appended immutably to your timeline.",
        routeHref: "/mastery",
        routeLabel: "Open Personal Memory",
        capabilities: [
          "Personal claims with stance (Believe / Tentative / Questioning / Rejected)",
          "Append-only belief revision timeline & self-correction history",
          "Acquisition contexts capturing your project goal & guiding question",
          "Unified knowledge graph: supports · contradicts · refines · supersedes",
        ],
        highlightMetric: "Immutable belief timeline",
      },
      {
        number: "02",
        code: "BLOOM 5–7 & LAB",
        title: "True Mastery & Personal Efficacy Lab",
        tagline: "Span all 7 Bloom levels and measure empirically which study method works best for you",
        desc: "Move beyond rote recall into Analyze, Evaluate, and Create exercises with metacognitive self-rubric grading. Run 14–30 day N-of-1 self-experiments to measure which technique gives you the highest 7-day delayed retention lift.",
        routeHref: "/mastery",
        routeLabel: "Open Bloom 5–7 Lab",
        capabilities: [
          "7-stage ladder: Exposure → Understand → Remember → Apply → Analyze → Evaluate → Create",
          "Metacognitive self-rubric grading before AI critique & claim promotion",
          "Method Attribution table computing retention & transfer lift per technique",
          "N-of-1 Self-Experiments to test Feynman vs Flashcards vs Quizzes on your own data",
        ],
        highlightMetric: "7 Bloom levels · N-of-1",
      },
      {
        number: "03",
        code: "LEARNER MODEL",
        title: "Pluggable Longitudinal Learner Model",
        tagline: "Separate “finished reading”, “correct with hints”, and “verified mastery” cleanly",
        desc: "Powered by learnerModelRegistry and Graph-Bayesian Engine v2 to estimate true P(know), flag illusions of competence (high confidence + wrong), trace root-cause missing prerequisites, and unify canonical concepts across courses.",
        routeHref: "/mastery",
        routeLabel: "Open Learner Diagnostics",
        capabilities: [
          "Unassisted P(know) estimation & κ calibration tracking",
          "Root-cause prerequisite gap propagation blocking downstream topics",
          "Cross-course canonical concept linking across semesters and years",
          "Recurring error taxonomy & Offline Replay research benchmark (AUC/Brier/ECE)",
        ],
        highlightMetric: "Graph-Bayesian v2",
      },
      {
        number: "04",
        code: "EPISTEMIC PARTNER",
        title: "Cognitive Augmentation & Independent Thinking",
        tagline: "Draft your own reasoning first (Think-First) before structured AI critique",
        desc: "Instead of offloading thought, draft your own argument first and invoke 5 structured critique modes: separate Facts, Inferences, Speculation, and Limits, expose hidden assumptions, steelman opposing views, and scan personal memory for contradictions.",
        routeHref: "/mastery",
        routeLabel: "Open Epistemic Partner",
        capabilities: [
          "5 modes: /critique · /assumptions · /steelman · /contradictions · Self-Explain",
          "Explicit epistemic tags: [Fact] · [Inference] · [Speculation] · [Limit]",
          "Cross-memory contradiction scan with 1-click claim revision creation",
          "14-day Cognitive Independence Index measuring Think-First vs AI Offload",
        ],
        highlightMetric: "Think-First · 0-AI fallback",
      },
      {
        number: "05",
        code: "SOVEREIGNTY 20Y",
        title: "20-Year Knowledge Sovereignty & Provenance",
        tagline: "Clear origin badges, open pwkb-v1 bundles, local_only cloud lock & Cascade Purge",
        desc: "Every piece of knowledge carries provenance (Source / Human / AI Inferred / AI Verified). Export your entire knowledge base directly to a local pwkb-v1 directory (Markdown+YAML, JSON-LD, JSONL, raw files & self-describing SCHEMA.md) verified with SHA-256.",
        routeHref: "/settings",
        routeLabel: "Open Sovereignty Controls",
        capabilities: [
          "Directory-based pwkb-v1 open export/import with no 64MB ZIP ceiling",
          "Independent SHA-256 verification via UI or scripts/verify-pwkb.mjs",
          "local_only privacy boundary hard-blocking Cloud AI at runtime (loopback Ollama only)",
          "Cascade Purge removing SQLite, FTS5, vector, AI logs, raw disk files + VACUUM",
        ],
        highlightMetric: "pwkb-v1 · SHA-256",
      },
    ],
  },
};
