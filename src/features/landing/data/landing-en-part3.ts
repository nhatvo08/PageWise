import type { LandingCopy } from "./landing-types";

export const LANDING_EN_PART3: Pick<
  LandingCopy,
  "quickstart" | "useCases" | "ctaFooter"
> = {
  quickstart: {
    eyebrow: "Local-First Architecture & Operations",
    title: "1-click setup, safe updates & full local ownership",
    subtitle:
      "No Docker required, no account walls, and no manual Node.js setup. The launcher downloads a SHA-256 verified portable Node 24 LTS runtime if needed, builds production assets, and opens localhost:3000.",
    stats: [
      { value: "13", label: "App Router Screens" },
      { value: "25", label: "Vertical Feature Slices" },
      { value: "14", label: "Core Plugin Sockets" },
      { value: "62", label: "SQLite + Drizzle Tables" },
      { value: "33", label: "Configurable AI Tasks" },
      { value: "5 Pillars", label: "Automated Eval Suite" },
    ],
    providersTitle: "Freedom of AI Models — Cloud or 100% Offline",
    providersSubtitle:
      "Assign separate models for Chat, Vision/YouTube, and Embeddings (e.g. nomic-embed-text, bge-m3) with ordered fallback chains.",
    providers: [
      { name: "Google Gemini", role: "Chat · Vision · YouTube Video", badge: "Multimodal" },
      { name: "OpenAI", role: "Chat Completions & Responses API", badge: "Fast" },
      { name: "Anthropic Claude", role: "Deep analysis, critique & writing", badge: "Long context" },
      { name: "Ollama / LM Studio", role: "1-click offline Local AI preset", badge: "Free · Private" },
      { name: "OpenAI-Compatible", role: "vLLM · Gateway · Custom routers", badge: "Flexible" },
    ],
    installTitle: "Install & launch in under 2 minutes",
    installSubtitle:
      "Pick your OS below. Automatically picks a free port (3000–3020) if 3000 is busy; subsequent launches reuse the cached build near-instantly.",
    copied: "Copied",
    copy: "Copy",
    updateLabel: "Update safely from GitHub (keeps 100% of your data)",
    updateCommand: "git pull origin main",
    updateWarning:
      "Stop PageWise (Ctrl+C) and back up data/ outside the repo first. Never run git clean -fdx, as it can delete your data/ folder!",
    extraToolsLabel: "Handy Power-User Commands",
    extraTools: [
      {
        label: "Install headless browser (JS web pages & YouTube transcripts)",
        cmd: "npm run browser:install",
        note: "Run once; Windows can also leverage preinstalled Microsoft Edge.",
      },
      {
        label: "Verify a pwkb-v1 Open Knowledge Bundle (SHA-256)",
        cmd: "node scripts/verify-pwkb.mjs <path-to-pwkb-dir>",
        note: "Independently validates all files and SHA-256 checksums outside the app.",
      },
      {
        label: "Force a clean production rebuild after major updates",
        cmd: "npm start -- --rebuild",
        note: "Run npm run doctor anytime to inspect local runtime health.",
      },
    ],
    tabs: [
      {
        id: "windows",
        label: "Windows",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\n.\\start.bat",
        note: "Or download ZIP from GitHub and double-click start.bat—auto-fetches portable Node 24 LTS if needed and opens localhost:3000.",
      },
      {
        id: "macos",
        label: "macOS",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\n./start.sh",
        note: "Or double-click start.command in Finder. Automatically tunes build memory to your machine.",
      },
      {
        id: "linux",
        label: "Linux",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\nchmod +x start.sh && ./start.sh",
        note: "If Playwright needs system libs on Linux, run: npx playwright-core install --with-deps chromium --only-shell.",
      },
      {
        id: "cli",
        label: "Node 24 CLI",
        command: "npm start -- --open",
        note: "For machines already running Node.js 24 LTS. Supports --rebuild and --host 0.0.0.0 for LAN access with Basic Auth.",
      },
    ],
    handbookCalloutTitle: "Want to master every data flow and architecture decision inside PageWise?",
    handbookCalloutDesc:
      "The repo bundles docs/PAGEWISE.md (an 18-chapter handbook, 365-day practice schedule, and 180-route reference)—import it straight into PageWise Reader to learn by doing!",
  },
  useCases: {
    eyebrow: "Real-World Workflows & FAQ",
    title: "Built for serious learners at every depth",
    subtitle:
      "From university exams and literature reviews to engineers building an independent multi-decade knowledge base.",
    personas: [
      {
        role: "Students & Exam Prep",
        headline: "Unify an entire semester & patch root-cause gaps",
        desc: "Combine PDF textbooks, PPTX slides, and YouTube lectures. Run 15-minute Fading Scaffold sessions, check prerequisite gaps in /mastery, and drill Bloom exams.",
        bullets: [
          "Cross-Doc RAG contrasting lecture slides with core textbooks",
          "Spot illusions of competence via κ confidence calibration",
          "Export clean presentations and reports from Artifact Studio",
        ],
        ctaHref: "/courses",
        ctaLabel: "Create Your First Course",
      },
      {
        role: "Researchers & Paper Readers",
        headline: "Critique rigorously & track evolving beliefs",
        desc: "Run /compare and /contradictions across papers, separate [Fact] from [Speculation] with Epistemic Partner, and maintain an immutable revision timeline in Personal Memory.",
        bullets: [
          "Verified [[unit:N]] citations jumping straight to exact passages",
          "Knowledge graph edges: supports / contradicts / refines",
          "N-of-1 experiments testing which study method gives highest lift",
        ],
        ctaHref: "/mastery",
        ctaLabel: "Open Mastery Hub",
      },
      {
        role: "Engineers & Self-Learners",
        headline: "Read technical specs, run Python/SQL & stay 100% private",
        desc: "Clip web docs via Web Clipper, run live Python/JS/SQL experiments inside Code Sandbox, lock internal docs to local_only with Ollama, and diagram architectures in .drawio.",
        bullets: [
          "Code Sandbox (Pyodide WASM / Local Python / Live Preview)",
          "local_only runtime lock hard-blocking Cloud AI egress",
          "Instant FTS5 full-text search across thousands of notes",
        ],
        ctaHref: "/chat",
        ctaLabel: "Try AI Chat & Sandbox",
      },
      {
        role: "Educators & Knowledge Workers",
        headline: "Turn years of reading into a 20-year open asset",
        desc: "Author Ribbon-edited PPTX decks and formula-backed XLSX sheets inside Artifact Studio, keep full origin provenance, and export open pwkb-v1 bundles anytime.",
        bullets: [
          "Office QA verified DOCX / XLSX / PPTX editing & Version Diff",
          "Open pwkb-v1 archive readable without installing PageWise",
          "Zero vendor lock-in · single portable data/ directory",
        ],
        ctaHref: "/settings",
        ctaLabel: "Explore Sovereignty",
      },
    ],
    faqTitle: "Frequently Asked Questions & Troubleshooting",
    faqSubtitle:
      "Key answers on privacy boundaries, 0-AI operation, pwkb-v1 open archives, and smooth daily operation.",
    faqs: [
      {
        q: "Does PageWise require an API key or an internet connection?",
        a: "No. Multi-format reading, highlighting, Markdown/Canvas notes, offline TOC concept seeding, 0-AI Epistemic Partner fallbacks, and FSRS reviews all work completely offline with zero API keys. For 100% offline AI, connect Ollama or LM Studio locally.",
      },
      {
        q: "How is an open pwkb-v1 bundle different from a standard ZIP backup?",
        a: "ZIP backups are optimized for quick full restores inside PageWise. An Open Knowledge Bundle (pwkb-v1) exports straight to a local directory with no 64MB ceiling—containing Markdown + YAML frontmatter, JSON-LD, JSONL, original files, a self-describing SCHEMA.md, and SHA-256 checksums so your knowledge stays readable 20 years from now without PageWise.",
      },
      {
        q: "How does the Local-Only privacy boundary protect sensitive material?",
        a: "When you mark a document, note, or course as Local-Only in /settings, resolveAiTaskRuntime hard-blocks all Cloud AI requests and allows only local loopback providers such as Ollama or LM Studio. Cascade Purge also lets you permanently scrub SQLite, FTS5, vectors, AI logs, and disk files with VACUUM.",
      },
      {
        q: "Why can a lesson show 100% read progress and scheduled flashcards while Mastery is not yet verified?",
        a: "That separation is intentional pedagogy: read progress tracks scrolling, FSRS schedules individual cards, while the Longitudinal Learner Model (/mastery) only promotes a concept to 'Verified' after unassisted retrieval and delayed retention evidence—preventing illusions of competence.",
      },
      {
        q: "Will updating from GitHub erase my books, notes, or flashcards?",
        a: "No. All personal data lives in data/ outside versioned source files. Stop the app (Ctrl+C), back up data/ externally, run git pull origin main, and start again—Drizzle migrations upgrade SQLite safely without touching your library. Never run git clean -fdx.",
      },
      {
        q: "What if a pasted web URL renders blank or port 3000 is already in use?",
        a: "For JS-rendered web pages, run npm run browser:install once and pick Automatic or Run JavaScript mode on import. If port 3000 is busy, the PageWise launcher automatically binds the next free port in 3001–3020 and prints the exact URL in the terminal.",
      },
    ],
  },
  ctaFooter: {
    badge: "Ready to own your knowledge",
    title: "Start your 20-year deep learning workspace today",
    subtitle:
      "Launch PageWise locally in seconds—import your first book, run a focused 10-minute study session, or build inside Artifact Studio & Code Sandbox.",
    primaryCta: "Open Dashboard Now",
    secondaryCta: "Configure AI & Sovereignty",
    quickLinksTitle: "Quick in-app destinations",
    quickLinks: [
      { label: "Dashboard", href: "/" },
      { label: "Study Session", href: "/study" },
      { label: "5-Pillar Mastery", href: "/mastery" },
      { label: "Library", href: "/library" },
      { label: "Courses", href: "/courses" },
      { label: "AI Chat & Sandbox", href: "/chat" },
      { label: "Notes Vault", href: "/notes" },
      { label: "FSRS Flashcards", href: "/flashcards" },
      { label: "Settings", href: "/settings" },
    ],
    stackNote:
      "Next.js 15 · React 19 · SQLite FTS5 + sqlite-vec · Drizzle ORM · ts-fsrs · Pyodide · pwkb-v1 · 5-Pillar Eval",
    tagline: "Deep reading, independent thinking & 20-year knowledge sovereignty — Local-First.",
  },
};
