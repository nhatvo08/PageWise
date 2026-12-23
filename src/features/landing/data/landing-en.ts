import type { LandingCopy } from "./landing-types";

export const LANDING_EN: LandingCopy = {
  nav: {
    features: "Features",
    workflow: "Workflow",
    architecture: "Local-First",
    useCases: "Use Cases",
    openWorkspace: "Open Workspace",
    themeLabel: "Theme",
    langToggleAria: "Switch to Vietnamese",
  },
  hero: {
    badge: "Local-First · Hybrid RAG (FTS5 + Vector) · FSRS",
    titleStart: "Turn every page into ",
    titleEmphasis: "living knowledge",
    titleEnd: " with AI tutoring",
    subtitle:
      "PageWise unifies multi-format deep reading, source-cited AI tutoring, bidirectional Canvas notes, Artifact Studio, and FSRS spaced repetition — running privately on your own computer.",
    primaryCta: "Launch Workspace",
    secondaryCta: "Explore Features",
    formatsLabel: "Native support:",
    trustPoints: [
      "100% local SQLite storage",
      "No account required · BYOK",
      "Offline-ready with Ollama",
    ],
    previewTabs: [
      { id: "studio", label: "Deep Reader & AI Tutor", badge: "Split-Pane" },
      { id: "artifacts", label: "Artifact Studio", badge: "DOCX · XLSX · PPTX" },
      { id: "notes", label: "Notes Vault & Canvas", badge: "Graph" },
      { id: "fsrs", label: "FSRS Flashcards", badge: "Review" },
    ],
  },
  bento: {
    eyebrow: "Active Learning Ecosystem",
    title: "Every deep study tool, harmonized in one calm workspace",
    subtitle:
      "Stop juggling disconnected PDF viewers, note apps, flashcard decks, and context-blind chatbots.",
    cards: {
      reader: {
        tag: "Multi-Format Reader",
        title: "Read, highlight, and question AI directly on every passage",
        desc: "Native support for PDF with text layer & OCR, EPUB, Word, Markdown, web articles (including JS rendering), and original PowerPoint slides. Highlight any line to explain, translate, or forge flashcards.",
        formats: ["PDF", "EPUB", "PPTX", "DOCX", "MD", "HTML"],
      },
      courses: {
        tag: "Cross-Doc RAG",
        title: "Course workspaces & cross-document synthesis exams",
        desc: "Bundle textbooks, lecture decks, and papers into a single course. Chat across all sources with verified citations, generate Bloom-aligned exams, and track unit-level mastery.",
        sampleDocs: ["Probability_Textbook.pdf", "Lecture_04_Slides.pptx", "Bayes_Paper.md"],
        sampleBadge: "3 linked sources · Verified citations",
      },
      notes: {
        tag: "Notes Vault & Canvas",
        title: "Bidirectional knowledge graph & infinite visual Canvas",
        desc: "Write Markdown with KaTeX math and Mermaid diagrams, link via [[wikilinks]] down to specific blocks (^block-id), filter with FTS5 operators, and turn queries into Canvas boards (.drawio compatible).",
        sampleQuery: 'tag:#ai task:open link:"Graph"',
      },
      fsrs: {
        tag: "Spaced Repetition",
        title: "Lock in long-term retention with FSRS scheduling",
        desc: "Convert highlights and notes into Q&A, Cloze deletion, or Image Occlusion cards. Scheduled by ts-fsrs for maximum memory efficiency and exportable to Anki (.apkg).",
        retentionLabel: "94% target retention",
        dueLabel: "18 cards due today",
      },
      artifacts: {
        tag: "Artifact Studio",
        title: "Generate, edit, and export Office files & charts inside chat",
        desc: "Ask AI for formula-powered XLSX spreadsheets, DOCX reports, PPTX slide decks, interactive charts, or layered SVG infographics — edit inline, inspect version diffs, and export clean files.",
        types: ["DOCX", "XLSX", "PPTX", "Charts", "SVG", "Mermaid", "React"],
      },
      video: {
        tag: "YouTube Study Mode",
        title: "Turn YouTube lectures into timestamped study lessons",
        desc: "Import captions automatically or transcribe speech & visuals via Gemini. Click timestamps to seek, loop tricky segments, run active self-checks, and chat with a segment-grounded tutor.",
        timestampLabel: "04:18 · Intuitive Bayes' Theorem",
        captionSample: "Updating posterior belief whenever new evidence arrives…",
      },
    },
  },
  workflow: {
    eyebrow: "Closed-Loop Mastery",
    title: "From raw reading material to durable understanding",
    subtitle:
      "Built around cognitive science: active interrogation, structured synthesis, and spaced retrieval.",
    steps: [
      {
        number: "01",
        shortTitle: "Ingest Anything",
        title: "Drop in books, decks, web articles, or YouTube lessons",
        desc: "PageWise segments each source into addressable knowledge units, indexing them locally with SQLite FTS5 and vector embeddings for millisecond hybrid retrieval.",
        highlights: [
          "Automatic table-of-contents & chapter segmentation",
          "Bundled Web Clipper extension for one-click saves",
          "YouTube transcript & Gemini speech/visual ingestion",
        ],
        routeHref: "/library",
        routeLabel: "Open Library",
      },
      {
        number: "02",
        shortTitle: "Read & Interrogate",
        title: "Study side-by-side with 4 pedagogical AI tutor modes",
        desc: "Switch between Standard, Socratic, Intuitive, and Exam prep modes. Every answer links straight back to exact passages via clickable [[unit:N]] source citations.",
        highlights: [
          "Instant Quick Actions on any highlighted sentence",
          "Cross-document RAG chat inside Course workspaces",
          "Interactive KaTeX math and inspectable Mermaid diagrams",
        ],
        routeHref: "/courses",
        routeLabel: "Explore Courses",
      },
      {
        number: "03",
        shortTitle: "Synthesize & Create",
        title: "Build linked notes, Canvas maps, and editable Artifacts",
        desc: "Distill concepts into your Markdown vault, run Feynman understanding checks, and spin up editable slides, spreadsheets, or visual diagrams inside Artifact Studio.",
        highlights: [
          "Bidirectional [[wikilinks]] & block-level embeds",
          "Review AI suggestions with inline Diff before saving",
          "Export clean DOCX, XLSX, PPTX, PNG, or SVG files",
        ],
        routeHref: "/notes",
        routeLabel: "Open Notes Vault",
      },
      {
        number: "04",
        shortTitle: "Retain Forever",
        title: "Reinforce mastery with FSRS cards, quizzes, and Study Coach",
        desc: "Turn passive reading into permanent recall. Generate cards straight from highlights, practice Bloom-leveled quizzes, and let Study Coach pinpoint weak chapters.",
        highlights: [
          "ts-fsrs scheduling reviews right before you forget",
          "Track study streaks, daily minute goals, and mastery",
          "Export decks to Anki (.apkg) whenever you want",
        ],
        routeHref: "/flashcards",
        routeLabel: "Review Flashcards",
      },
    ],
  },
  architecture: {
    eyebrow: "Local-First Architecture",
    title: "Your library lives on your disk — nowhere else",
    subtitle:
      "No hidden subscriptions, no vendor lock-in, and no uploading your private books to third-party clouds. Own your SQLite database and plug in any AI model you trust.",
    pillars: [
      {
        title: "SQLite + Hybrid FTS5 & Vector RAG",
        desc: "Full-text search and sqlite-vec similarity run right inside your local pagewise.db file. Back up your entire knowledge base by copying one folder.",
        metric: "0ms cloud latency",
      },
      {
        title: "Bring Your Own AI · Encrypted Keys",
        desc: "Connect OpenAI, Google Gemini, Anthropic Claude, or stay 100% air-gapped with Ollama. All API keys are encrypted locally before hitting disk.",
        metric: "BYOK · Local encryption",
      },
      {
        title: "One-Click Cross-Platform Launcher",
        desc: "Smart launchers verify Node.js 24 LTS, fetch a portable runtime if needed, auto-tune build memory for your machine, and open your browser automatically.",
        metric: "Windows · macOS · Linux",
      },
    ],
    providersTitle: "Freedom to choose every model",
    providersSubtitle: "Assign different providers for Chat, Vision, and Embeddings in Settings.",
    providers: [
      { name: "Google Gemini", role: "Chat · Vision · Video", badge: "Multimodal" },
      { name: "OpenAI", role: "GPT & Reasoning", badge: "Fast & Capable" },
      { name: "Anthropic Claude", role: "Deep Analysis & Writing", badge: "Long Context" },
      { name: "Ollama Local", role: "100% Offline Inference", badge: "Private & Free" },
      { name: "OpenAI-Compatible", role: "vLLM · LM Studio · Proxy", badge: "Flexible" },
    ],
    quickstart: {
      title: "Up and running in under a minute",
      subtitle: "No Docker setup, no external database, and no mandatory .env file required.",
      copied: "Copied",
      copy: "Copy",
      tabs: [
        {
          id: "windows",
          label: "Windows",
          command: ".\\start.bat",
          note: "Double-click start.bat — automatically fetches portable Node 24 LTS if needed and opens localhost:3000.",
        },
        {
          id: "unix",
          label: "macOS / Linux",
          command: "./start.sh",
          note: "Or double-click start.command on macOS. Installs locked deps, tunes build memory, and launches.",
        },
        {
          id: "terminal",
          label: "Node.js CLI",
          command: "npm start -- --open",
          note: "For machines with Node.js 24 LTS installed. Run npm run doctor anytime to verify environment health.",
        },
      ],
    },
  },
  useCases: {
    eyebrow: "Crafted for Serious Learners",
    title: "Built to elevate how you master complex subjects",
    subtitle:
      "Whether you are acing university exams, digesting dense technical specs, or cultivating a lifelong reading vault.",
    personas: [
      {
        role: "Students & Researchers",
        headline: "Unify an entire semester inside one Course workspace",
        desc: "Bring PDF textbooks, professor PPTX slides, and YouTube lectures together. Generate synthesis exams and review FSRS decks before finals.",
        bullets: [
          "Cross-Doc RAG compares lecture slides against textbooks",
          "Study Coach flags weak units automatically",
          "Export clean reports & slide decks from Artifact Studio",
        ],
        ctaHref: "/courses",
        ctaLabel: "Create your first course",
      },
      {
        role: "Engineers & Technologists",
        headline: "Digest RFCs, papers, and architecture books in half the time",
        desc: "Capture web articles via Web Clipper, highlight equations or protocols for intuitive AI breakdowns, and map systems onto an infinite Canvas.",
        bullets: [
          "Run completely offline with Ollama on sensitive docs",
          "Crisp KaTeX math, syntax highlighting & Mermaid graphs",
          "Instant FTS5 operator queries across thousands of notes",
        ],
        ctaHref: "/library",
        ctaLabel: "Import technical docs",
      },
      {
        role: "Lifelong Deep Readers",
        headline: "Read deeply and keep every insight alive for years",
        desc: "A serene reading environment in Light, Dark, and warm Sepia with Newsreader editorial typography. Every highlight stays woven into your personal vault.",
        bullets: [
          "Customizable font family, size, and comfortable line height",
          "Socratic AI mode challenges your assumptions as you read",
          "Plain SQLite ownership — your knowledge stays yours",
        ],
        ctaHref: "/notes",
        ctaLabel: "Explore Notes Vault",
      },
    ],
    faqTitle: "Frequently Asked Questions",
    faqs: [
      {
        q: "Does PageWise require an account or constant Internet connection?",
        a: "No account is ever required. Reading, highlighting, note-taking, Canvas mapping, and FSRS flashcard reviews work 100% offline. Pair with Ollama and even AI tutoring stays completely offline.",
      },
      {
        q: "Where are my books, notes, and API keys stored?",
        a: "Everything lives inside ./data on your computer (pagewise.db, uploads, note assets). AI provider API keys are encrypted with a local secret before being stored in SQLite.",
      },
      {
        q: "Which document formats are supported out of the box?",
        a: "PDF (text layer & OCR), EPUB, Word (.docx), PowerPoint (.pptx with Original slide view and Text view), Markdown (.md), Plain Text (.txt), Web URLs (including headless JS rendering), and YouTube video lessons.",
      },
      {
        q: "Can I switch themes and languages anytime?",
        a: "Yes! PageWise ships with full Vietnamese and English interfaces plus Dark, Light, and Sepia themes. Try switching them right now from the top navigation bar on this page.",
      },
    ],
  },
  ctaFooter: {
    badge: "Ready to Begin",
    title: "Upgrade the way you read, think, and remember today",
    subtitle:
      "Step straight into your local PageWise workspace — upload your first book or start a fresh note in seconds.",
    primaryCta: "Open Dashboard",
    secondaryCta: "Configure AI in Settings",
    quickLinksTitle: "Jump straight into the app",
    quickLinks: [
      { label: "Dashboard", href: "/" },
      { label: "Library", href: "/library" },
      { label: "Courses", href: "/courses" },
      { label: "Notes Vault", href: "/notes" },
      { label: "FSRS Flashcards", href: "/flashcards" },
      { label: "AI Chat", href: "/chat" },
      { label: "Settings", href: "/settings" },
    ],
    stackNote: "Built with Next.js 15 · React 19 · SQLite FTS5 + sqlite-vec · Drizzle ORM · ts-fsrs",
    tagline: "Local-first AI deep reading & active learning workspace.",
  },
};
