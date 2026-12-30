import type { LandingCopy } from "./landing-types";

export const LANDING_EN_PART2: Pick<LandingCopy, "handbook" | "commands"> = {
  handbook: {
    eyebrow: "Detailed Module-by-Module Handbook",
    title: "How every PageWise tool works from first import to lifelong mastery",
    subtitle:
      "Browse each chapter below for concrete workflows, practical tips, and power-user settings across the entire project.",
    tipLabel: "Pro Tip",
    chapters: [
      {
        id: "ingest",
        number: "CH. 01",
        shortTitle: "Library, Web JS & YouTube",
        title: "Multi-format ingestion, JS-rendered web articles, and YouTube lessons",
        subtitle:
          "Every source is segmented into addressable knowledge units, indexed with accent-insensitive FTS5 full-text search and local sqlite-vec embeddings.",
        routeHref: "/library",
        routeLabel: "Open Library (/library)",
        callouts: [
          { label: "File Formats", value: "PDF (+OCR) · EPUB · PPTX · DOCX · MD · TXT · HTML" },
          { label: "Web Extractor", value: "Automatic · Run JavaScript (Playwright) · Static HTML" },
          { label: "YouTube Study", value: "6 ingest modes · up to 120 segments · .srt/.vtt import" },
        ],
        steps: [
          {
            title: "1. Read PowerPoint (PPTX) in Original & Text modes",
            detail:
              "Opens in Original slide layout by default so diagrams stay crisp. Switch to Text mode to highlight passages, run keyword search, or let AI inspect indexed slide charts and imagery.",
          },
          {
            title: "2. Clip JavaScript-heavy web pages cleanly",
            detail:
              "Automatic mode fetches static HTML first and seamlessly falls back to an isolated headless browser for SPA/JS pages. Run npm run browser:install once (Windows can reuse built-in Edge).",
          },
          {
            title: "3. Turn YouTube lectures into timestamped study modules",
            detail:
              "Use zero-cost public captions/chapters or configure Google Gemini Vision to transcribe audio and annotate visual slides. Click timestamps to jump, loop tough segments, and run Self-check.",
          },
        ],
        proTip:
          "If a long YouTube import is interrupted, simply resubmit with the same settings in the same tab—PageWise resumes from the last completed segment.",
      },
      {
        id: "reader",
        number: "CH. 02",
        shortTitle: "Deep Reader & AI Tutor",
        title: "Split-Pane reading room paired with a 4-mode grounded AI tutor",
        subtitle:
          "Left pane offers calm typography (Newsreader, Dark/Light/Sepia); right pane hosts Study Studio combining Chat, Notes, Flashcards, Quizzes, Mindmaps, and Coach.",
        routeHref: "/library",
        routeLabel: "Pick a Document to Read",
        callouts: [
          { label: "Grounded Citations", value: "Clickable [[unit:N]] badges jump straight to source" },
          { label: "4 Tutor Modes", value: "Standard · Socratic · Intuitive · Exam" },
          { label: "Studio Generators", value: "Feynman Check · Glossary · Cheatsheet · Mindmap" },
        ],
        steps: [
          {
            title: "1. Highlight to explain, annotate, or cross-reference other books",
            detail:
              "Select any sentence to ask AI, create a flashcard, save a note, or click Cross-reference other documents to jump directly to matching passages elsewhere in your library.",
          },
          {
            title: "2. Match pedagogical style to your learning goal",
            detail:
              "Use Standard for crisp source-grounded answers, Socratic for guiding questions, Intuitive for concrete analogies, and Exam mode for high-yield points and common traps.",
          },
          {
            title: "3. Write parallel notes & run Feynman understanding checks",
            detail:
              "Draft Markdown with KaTeX math and Mermaid diagrams side by side, insert [[unit:N|Label]] anchors, and run Feynman Check to expose vague or unsupported explanations.",
          },
        ],
        proTip:
          "Use your browser Back button right after jumping via cross-book lookup to return immediately to your previous reading position.",
      },
      {
        id: "study-courses",
        number: "CH. 03",
        shortTitle: "Study Sessions, FSRS & Courses",
        title: "Fading Scaffold recall, FSRS flashcards, and Cross-Doc Courses",
        subtitle:
          "Combine structured active retrieval (/study, /flashcards) with multi-source synthesis across an entire semester (/courses).",
        routeHref: "/study",
        routeLabel: "Open Study Session (/study)",
        callouts: [
          { label: "Fading Scaffold", value: "Progressive cue reduction L4 → L1 + κ confidence" },
          { label: "Spaced Repetition", value: "ts-fsrs (Again / Hard / Good / Easy) · .apkg export" },
          { label: "Cross-Doc RAG", value: "/compare · /contradictions · Deep Research · Audio" },
        ],
        steps: [
          {
            title: "1. Launch a 5–30 minute daily session from Today or /study",
            detail:
              "PageWise blends due FSRS cards, fragile concepts, and unassisted retrieval prompts. Rate your confidence before revealing answers to detect overconfident mistakes.",
          },
          {
            title: "2. Unify textbooks, slides, and videos inside a Course (/courses)",
            detail:
              "Ask questions across every source simultaneously, branch exploratory threads, generate Bloom exams, build Knowledge Graphs, and listen to Audio summaries.",
          },
          {
            title: "3. Approve AI course changes through Action Cards",
            detail:
              "Whenever AI proposes updating a study plan, adding flashcards, or drafting a course exam, PageWise renders an explicit Action Card so nothing mutates SQLite without your approval.",
          },
        ],
        proTip:
          "Enable LAN access and tap 'Add to Home Screen' on your phone or tablet to review FSRS cards smoothly as a lightweight PWA.",
      },
      {
        id: "studio-sandbox",
        number: "CH. 04",
        shortTitle: "Artifact Studio & Sandbox",
        title: "Office-grade Ribbon editing, Code Sandbox & MCP Extensions",
        subtitle:
          "Turn AI Chat (/chat) into a complete creation studio: author live-editable Office files, execute Python/JS/SQL safely in Sandbox, and extend via Playbooks or MCP.",
        routeHref: "/chat",
        routeLabel: "Open AI Chat (/chat)",
        callouts: [
          { label: "Artifact Studio", value: "DOCX · XLSX (Formulas) · PPTX · SVG · React · .ics" },
          { label: "Code Sandbox", value: "IDE + Notebook · Pyodide WASM / Local Python · SQL" },
          { label: "Extension Studio", value: "10-sec Playbooks · JSON Plugins · MCP Servers" },
        ],
        steps: [
          {
            title: "1. Generate, Ribbon-edit, run Office QA & export",
            detail:
              "Type /artifact <request> to draft DOCX (pagination, margin comments), XLSX (SUMIF/VLOOKUP formulas, conditional formatting), or multi-layer PPTX slides. Verify with Office QA Banner, inspect Version Diff, then run /export.",
          },
          {
            title: "2. Run real code in Sandbox (IDE & Notebook modes)",
            detail:
              "Execute Python in-browser via Pyodide WASM or Local Python (auto-capturing matplotlib charts), render live HTML/JSX/TSX/SVG previews, query CSV/JSON/XLSX/SQLite with SQL, toggle Strict Offline, save Snapshots, and export .zip.",
          },
          {
            title: "3. Install Playbooks in 10 seconds & connect MCP servers",
            detail:
              "Open AI Chat Settings → Extension Studio to install /critique, /exam-drill, /exec-brief, /atomic-notes or import custom JSON plugins and external MCP tool servers.",
          },
        ],
        proTip:
          "Press Ctrl+S (⌘+S) inside Artifact Studio to commit a named version for Undo and visual Diff comparisons; the ● indicator flags unsaved edits.",
      },
      {
        id: "notes-clipper",
        number: "CH. 05",
        shortTitle: "Notes, Canvas & Clipper",
        title: "Second brain with block links, .drawio Canvas & Web Clipper",
        subtitle:
          "Turn Markdown notes, KaTeX equations, Mermaid charts, and FTS5 search results into visual boards linked directly back to your source books.",
        routeHref: "/notes",
        routeLabel: "Open Notes Vault (/notes)",
        callouts: [
          { label: "Deep Linking", value: "[[Note#^block-id]] & live transclusion ![[Note#^id]]" },
          { label: "Canvas & Draw.io", value: "1-click search → Canvas · native .drawio import/export" },
          { label: "Web Clipper", value: "Chrome/Edge extension in extensions/pagewise-clipper" },
        ],
        steps: [
          {
            title: "1. Anchor paragraphs with ^block-id and transclude cleanly",
            detail:
              "Append ^block-id to any paragraph to link it via [[Graph#^edge-1|Definition]] or embed the live passage into another note using ![[Graph#^edge-1]].",
          },
          {
            title: "2. Filter with FTS5 operators and spawn a Canvas in 1 click",
            detail:
              "Combine tag:#ai, path:\"Project\", task:open, property:status=\"Active\", link:\"Graph\", and is:pinned — then click Create Canvas to lay out every matching note and edge automatically.",
          },
          {
            title: "3. Load the Chrome / Edge Web Clipper",
            detail:
              "Enable Developer mode → Load unpacked extensions/pagewise-clipper → generate a token in /settings?tab=diagnostics → right-click any web selection to save straight to PageWise.",
          },
        ],
        proTip:
          "FTS5 search in Notes automatically normalizes Vietnamese diacritics and case so queries stay fast and forgiving.",
      },
      {
        id: "ai-sovereignty",
        number: "CH. 06",
        shortTitle: "AI, Sovereignty & PAGEWISE.md",
        title: "Multi-provider AI routing, Knowledge Sovereignty & 365-day handbook",
        subtitle:
          "Assign specialized models per task, lock sensitive sources to Local-Only, and master the codebase with the bundled handbook.",
        routeHref: "/settings",
        routeLabel: "Open Settings (/settings)",
        callouts: [
          { label: "3-Scope Overrides", value: "Global → Course → Document + Fallback chains" },
          { label: "Local Security", value: "Encrypted data/.secret keys · local_only guard" },
          { label: "Bundled Book", value: "docs/PAGEWISE.md (18 chapters · 365-day curriculum)" },
        ],
        steps: [
          {
            title: "1. Mix cloud & local models for Chat, Vision, and Embeddings",
            detail:
              "Route Gemini for YouTube Vision, Claude/GPT for deep synthesis, or click 'Apply optimal Local AI preset' for Ollama/LM Studio (8,192 context, >=180s timeout, strict JSON repair).",
          },
          {
            title: "2. Lock Local-Only & export open pwkb-v1 archives",
            detail:
              "Mark confidential books, notes, or courses as Local-Only to block Cloud AI at runtime. Export pwkb-v1 directories (Markdown + JSON-LD + JSONL + raw files + SCHEMA.md) with SHA-256 verification.",
          },
          {
            title: "3. Import docs/PAGEWISE.md directly into PageWise",
            detail:
              "The repository ships with an 18-chapter interactive manual & 365-day practice curriculum at docs/PAGEWISE.md—import it straight into your Library to study PageWise inside PageWise.",
          },
        ],
        proTip:
          "Quick backups only require copying the data/ folder. For 20-year app-independent archival, export an Open Knowledge Bundle (pwkb-v1).",
      },
    ],
  },
  commands: {
    eyebrow: "Power-User Quick Reference",
    title: "Slash Commands, FTS5 Search Operators & System Shortcuts",
    subtitle:
      "Filter by workspace area or search instantly to master every shortcut across AI Chat, Courses, Epistemic Partner, and Notes.",
    searchPlaceholder: "Search commands, operators, or keys (e.g. /artifact, tag:, Ctrl+K)...",
    emptyText: "No commands match your filter.",
    filterLabels: {
      all: "All",
      chat: "AI Chat & Artifact",
      courses: "Courses (Cross-Doc)",
      epistemic: "Independent Thinking",
      fts: "FTS5 Search",
      shortcuts: "Shortcuts",
    },
    items: [
      {
        syntax: "/artifact <request>",
        category: "chat",
        scope: "AI Chat (/chat)",
        desc: "Generate live-editable DOCX, formula-driven XLSX, multi-layer PPTX, SVG, Mermaid, React, or .ics schedules.",
      },
      {
        syntax: "/export <filename>",
        category: "chat",
        scope: "AI Chat (/chat)",
        desc: "Export the latest Artifact version directly to .docx, .xlsx, .pptx, .png, or .svg on disk.",
      },
      {
        syntax: "/exec-brief · /atomic-notes",
        category: "chat",
        scope: "Playbook Extension",
        desc: "Produce crisp executive summaries or split dense material into linked atomic notes.",
      },
      {
        syntax: "/exam-drill",
        category: "chat",
        scope: "Playbook Extension",
        desc: "Run targeted exam drills with detailed explanations for each reasoning gap.",
      },
      {
        syntax: "/compare",
        category: "courses",
        scope: "Courses (/courses)",
        desc: "Build a structured matrix comparing definitions, claims, or methods across multiple course sources.",
      },
      {
        syntax: "/contradictions",
        category: "courses",
        scope: "Courses & Mastery",
        desc: "Detect conflicts across course documents or against claims stored in Personal Intellectual Memory.",
      },
      {
        syntax: "/summarize · /quiz · /flashcards",
        category: "courses",
        scope: "Courses (/courses)",
        desc: "Generate structured course overviews, Bloom quizzes, or FSRS flashcard sets across selected sources.",
      },
      {
        syntax: "/critique",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Critique your Think-First draft while separating [Fact], [Inference], [Speculation], and [Limit].",
      },
      {
        syntax: "/assumptions",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Surface hidden, unverified assumptions underneath your argument or design decision.",
      },
      {
        syntax: "/steelman",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Construct the strongest fair counter-argument to stress-test your current stance.",
      },
      {
        syntax: "tag:#ai -tag:archive",
        category: "fts",
        scope: "Notes Vault (/notes)",
        desc: "Match notes tagged #ai (including nested tags like ai/rag) while excluding archive.",
      },
      {
        syntax: 'path:"Project/Week 1" task:open',
        category: "fts",
        scope: "Notes Vault (/notes)",
        desc: "Filter notes inside a specific folder that still contain open Markdown [ ] tasks.",
      },
      {
        syntax: 'property:status="Active" link:"Graph"',
        category: "fts",
        scope: "Notes Vault (/notes)",
        desc: "Combine frontmatter property filters with outbound link matching; also supports is:pinned, is:daily, is:linked.",
      },
      {
        syntax: "Ctrl + K / ⌘ + K",
        category: "shortcuts",
        scope: "Global",
        desc: "Open the Command Palette to jump to any document, course, note, quick create action, or theme.",
      },
      {
        syntax: "Ctrl + S · Ctrl + Z",
        category: "shortcuts",
        scope: "Artifact Studio & Notes",
        desc: "Commit a new versioned snapshot for Diff review or undo edits inside the editor.",
      },
      {
        syntax: "[[Note#^block-id]] · ![[Note#^id]]",
        category: "shortcuts",
        scope: "Notes & Reader",
        desc: "Link or transclude an exact paragraph rather than an entire document.",
      },
    ],
  },
};
