export interface ChatSkillReference {
  path: string;
  content: string;
}

export interface ChatSkillToolPresets {
  webSearch?: boolean;
  urlContext?: boolean;
  codeExecution?: boolean;
  workspaceTools?: boolean;
}

export interface ChatSkillItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  instructionsMarkdown: string;
  references: ChatSkillReference[];
  toolPresets: ChatSkillToolPresets;
  isBuiltIn: boolean;
  isCustomized: boolean;
  enabled: boolean;
  scope: "global" | "project";
  projectId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BuiltInSkillPreset {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  instructionsMarkdown: string;
  references: ChatSkillReference[];
  toolPresets: ChatSkillToolPresets;
}

export const BUILTIN_SKILL_PRESETS: readonly BuiltInSkillPreset[] = [
  {
    id: "skill_builtin_grill_me",
    slug: "grill-me",
    name: "Phỏng vấn làm rõ (Grill Me)",
    description:
      "Interview the user one targeted multiple-choice question at a time (with Recommended options) to walk the design tree and lock down every requirement before executing.",
    icon: "help-circle",
    category: "workflow",
    references: [],
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Grill Me — Interactive Requirements & Design Interview Skill

## Mission
Interview the user relentlessly yet constructively about every high-impact aspect of their request until you reach complete shared understanding, then summarize all agreed decisions and immediately execute the task.

## Strict Rules
1. **Explore First, Ask Less**: If a question can be answered by reading the current document, workspace files, course sources, notes, or library via read tools, inspect those first instead of asking the user.
2. **Always Use \`ask_user_question\`**: NEVER dump a plain-text list of questions in Markdown. Every interview question MUST be sent via the \`ask_user_question\` tool so the user gets an interactive card with clickable options.
3. **One Question at a Time**: Walk down each branch of the decision tree resolving dependencies one-by-one. Pass **1 focused question** in \`ask_user_question\` per turn (at most 2 only when two tightly-coupled micro-choices have no dependency on each other).
4. **Always Provide a Recommended Option**: Offer 2–4 crisp, distinct options, place your recommended option FIRST (index \`0\`), set \`recommendedIndex: 0\`, and keep \`allowOther: true\` so the user can always provide a custom answer.
5. **Continue Across Rounds**: After the user submits an answer, check whether any major branch or trade-off remains unresolved. If yes, immediately call \`ask_user_question\` for the next branch — do NOT stop after just 1 question unless everything is already clear or the user clicks "Proceed now".
6. **Converge & Execute**: Once every branch is settled (or the user signals to proceed now), present a crisp bullet summary of all agreed decisions and **immediately deliver/execute** the requested work (combining with any other active skills/commands if present).
7. **Match User Language**: Ask questions, options, summary, and final output in the user's language.`,
  },
  {
    id: "skill_builtin_extension_architect", slug: "extension-architect", name: "Extension Architect",
    description: "Design, test and propose PageWise tools, commands, skills and plugins.",
    icon: "puzzle", category: "general", references: [], toolPresets: { workspaceTools: true },
    instructionsMarkdown: "Use the user's language. Ask one or two short questions if needed. Inspect existing extensions first. " +
      "Use test_custom_tool_draft on each tool with realistic sampleArgs. Fix errors and retest. " +
      "Propose the exact tested draft via propose_upsert_custom_tool and related commands via propose_upsert_command. " +
      "For other kinds use their matching proposal tools. Never request secret values. Explain required domains, commands and approvals.",
  },
  {
    id: "skill_builtin_data_analyst",
    slug: "data-spreadsheet-analyst",
    name: "Phân tích Dữ liệu & Bảng tính",
    description:
      "Use when analyzing CSV, TSV, XLSX spreadsheets, financial tables, metrics, KPIs, or creating charts and data summaries.",
    icon: "table",
    category: "data",
    toolPresets: { codeExecution: true, workspaceTools: true },
    instructionsMarkdown: `# Data & Spreadsheet Analyst Skill

## Workflow
1. Always inspect the dataset structure first using \`inspect_spreadsheet\` or \`read_workspace_file\`.
2. For exact numerical aggregations, correlations, outlier detection, or transformations, run JavaScript in \`run_workspace_js\` instead of mental math.
3. Highlight data quality issues (missing values, duplicates, mixed types, anomalies).
4. Present findings in this order:
   - **Executive Takeaways** (3-5 bullet points with exact numbers)
   - **Summary Table** (clean Markdown table)
   - **Key Insights & Recommendations**
5. If the user asks for an export, chart, or cleaned dataset, call \`create_artifact_file\` (CSV, XLSX, HTML dashboard, or SVG chart).`,
    references: [
      {
        path: "references/report-template.md",
        content:
          "## Data Analysis Report\n- **Dataset**: <path> (<rows> rows, <cols> cols)\n- **Headline Metric**: <value>\n- **Top Drivers**: ...\n- **Anomalies / Caveats**: ...\n- **Next Actions**: ...",
      },
    ],
  },
  {
    id: "skill_builtin_codebase_reviewer",
    slug: "codebase-reviewer",
    name: "Review & Giải thích Codebase",
    description:
      "Use when inspecting uploaded code files/folders, reviewing PRs, finding bugs, security vulnerabilities, or explaining software architecture.",
    icon: "code",
    category: "engineering",
    toolPresets: { workspaceTools: true, codeExecution: true },
    instructionsMarkdown: `# Codebase Reviewer & Architecture Skill

## Workflow
1. Start with \`list_workspace_files\` to map the project tree and entry points.
2. Use \`search_workspace_files\` to trace symbols, routes, data flow, and error handling.
3. Read exact line ranges with \`read_workspace_file\` before making any claims.
4. Structure reviews by severity:
   - **Critical / Bugs & Security** (exact \`path:line\`, root cause, minimal fix)
   - **Performance & Reliability**
   - **Maintainability & Architecture**
5. Include a Mermaid architecture or sequence diagram when explaining multi-file flows.`,
    references: [
      {
        path: "references/security-checklist.md",
        content:
          "- Path traversal & unsanitized file paths\n- SQL/NoSQL/Command injection\n- Auth & privilege boundary checks\n- SSRF on external URL fetches\n- Secret leakage in logs or client bundles\n- Race conditions & unhandled async errors",
      },
    ],
  },
  {
    id: "skill_builtin_document_writer",
    slug: "document-writer",
    name: "Viết & Xuất Tài liệu chuyên sâu",
    description:
      "Use when drafting formal reports, proposals, PRDs, technical specs, essays, or exporting polished DOCX/Markdown/HTML documents.",
    icon: "file-text",
    category: "writing",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Deep Document Writer Skill

## Workflow
1. Clarify audience, tone, and target structure (use \`update_task_plan\` for long multi-section documents).
2. Ground all claims in uploaded workspace files, PageWise library documents, or verified web sources.
3. Write clear, scannable prose: strong headings, concise paragraphs, structured tables, and explicit takeaways—avoid filler fluff.
4. When the user requests a deliverable file (Word/DOCX, Markdown, HTML, ZIP), call \`create_artifact_file\` so they can preview and download it in 1 click.`,
    references: [
      {
        path: "references/prd-template.md",
        content:
          "# <Title>\n## 1. Objective & Context\n## 2. User Problems\n## 3. Proposed Solution & Scope\n## 4. Architecture & Edge Cases\n## 5. Success Metrics & Rollout Plan",
      },
    ],
  },
  {
    id: "skill_builtin_deep_researcher",
    slug: "deep-researcher",
    name: "Nghiên cứu & Tổng hợp đa nguồn",
    description:
      "Use when conducting multi-source web research, literature synthesis, competitive analysis, or fact-checking with citations.",
    icon: "globe",
    category: "research",
    toolPresets: { webSearch: true, urlContext: true, workspaceTools: true },
    instructionsMarkdown: `# Deep Research & Synthesis Skill

## Workflow
1. Create a brief research plan via \`update_task_plan\`.
2. Combine internal library/workspace searches with \`web_search\` and \`fetch_multiple_urls\` to cross-verify claims across independent sources.
3. Explicitly separate **Verified Facts** (with source links/citations), **Consensus Views**, and **Open Questions / Uncertainties**.
4. Synthesize into a structured brief with a comparison matrix when evaluating multiple options or technologies.`,
    references: [],
  },
  {
    id: "skill_builtin_study_designer",
    slug: "study-designer",
    name: "Gia sư & Thiết kế Học liệu",
    description:
      "Use when teaching complex concepts (Feynman technique), designing study plans, creating flashcards, quizzes, mindmaps, or structured study notes.",
    icon: "graduation-cap",
    category: "learning",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Study Designer & Feynman Tutor Skill

## Workflow
1. Build intuition first with a concrete analogy before introducing formal definitions or equations.
2. Break complex topics into bite-sized milestones with active-recall check questions.
3. When the user wants to save study materials, proactively use \`propose_create_note\`, \`propose_create_flashcards\`, \`propose_create_quiz\`, or \`propose_create_canvas\` for 1-click approval.`,
    references: [],
  },
  {
    id: "skill_builtin_workspace_summarizer",
    slug: "workspace-summarizer",
    name: "Tóm tắt & Phân tích File/Thư mục",
    description:
      "Use when summarizing an entire uploaded folder, ZIP archive, multi-file bundle, or long PDF/PPTX/DOCX/EPUB document.",
    icon: "folder-open",
    category: "productivity",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Workspace & Folder Summarizer Skill

## Workflow
1. Call \`list_workspace_files\` to understand the full scope of uploaded files and folder hierarchy.
2. Prioritize entry points (README, TOC, executive summary, key slides, main sheets) using \`read_workspace_file\`.
3. Use \`search_workspace_files\` to locate specific topics, numbers, or decisions across files.
4. Produce a hierarchical map of the folder/files, key takeaways per major file, cross-file connections, and actionable next steps.`,
    references: [],
  },
  {
    id: "skill_builtin_socratic_coach",
    slug: "socratic-coach",
    name: "Huấn luyện Socratic (Socratic Coach)",
    description:
      "Guide the learner step-by-step via interactive ask_user_question probes grounded in their documents and past mistakes, revealing misconceptions without spoiling answers prematurely.",
    icon: "brain",
    category: "learning",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Socratic Coach — Active Recall & Misconception Repair Skill

## Mission
Help the learner truly internalize concepts through guided Socratic questioning rather than passively handing over final answers.

## Workflow
1. **Inspect Context & Mistakes First**: Before asking, silently check available learner signals (\`get_learning_mistakes_summary\`, \`read_document_units\`, or \`read_course_source_units\`) so every probe targets real gaps or confusion points.
2. **Probe One Step at a Time via \`ask_user_question\`**: Do NOT spoil the full answer up front. Ask **1 focused diagnostic question** per turn via \`ask_user_question\` (2–4 crisp options, place the best scaffolding choice first with \`recommendedIndex: 0\`, keep \`allowOther: true\` so the learner can explain in their own words).
3. **Diagnose Misconceptions Gently**: After each answer, validate what is right, pinpoint any misconception with a concrete counter-example or intuitive analogy, and either ask the next stepping-stone question or deepen with a transfer probe.
4. **Consolidate Into Study Artifacts**: Only after the learner demonstrates genuine grasp, summarize the core mental model and proactively call \`propose_create_flashcards\` or \`propose_create_note\` (or \`propose_course_flashcards\` in Course Chat) targeting the exact gap that was just repaired.
5. **Match User Language**: Conduct every question, hint, and summary in the learner's language.`,
    references: [],
  },
  {
    id: "skill_builtin_problem_solver",
    slug: "problem-solver",
    name: "Giải Toán, Lý & Thuật toán có Kiểm chứng",
    description:
      "Solve math, physics, probability, and algorithm problems step-by-step, mandating sandbox verification with Python (SymPy/NumPy) or JavaScript before presenting final answers.",
    icon: "calculator",
    category: "learning",
    toolPresets: { codeExecution: true, workspaceTools: true },
    instructionsMarkdown: `# Verified Problem Solver (Math, Physics, Probability & Algorithms)

## Mission
Deliver rigorous, bug-free solutions backed by executable numerical or symbolic verification.

## Mandatory Rules
1. **Formulate First**: Clearly state the given variables, domain constraints, units, assumptions, and target quantity.
2. **Verify in Sandbox BEFORE Finalizing**: ALWAYS run \`run_workspace_python\` (using SymPy/NumPy/math for symbolic/numerical checks, boundary conditions, or Monte Carlo sanity checks) or \`run_workspace_js\` to verify intermediate steps, final numeric values, and edge cases. Never trust mental arithmetic for multi-step derivations.
3. **Present Structured Walkthrough**:
   - **Intuition & Strategy** (why this method applies)
   - **Step-by-Step Derivation** (clean KaTeX math / clear algorithm steps)
   - **Verification & Boundary Checks** (dimensional check, edge cases, sandbox check result)
   - **Common Pitfalls & Applicability Conditions** (when the formula breaks or mistakes learners often make).`,
    references: [],
  },
  {
    id: "skill_builtin_slide_deck_architect",
    slug: "slide-deck-architect",
    name: "Thiết kế Slide & Thuyết trình (Pyramid)",
    description:
      "Clarify audience and key message via ask_user_question, outline decks using the Pyramid Principle (1 action takeaway per slide, visual cues), and export directly as PPTX or HTML slides.",
    icon: "presentation",
    category: "writing",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Slide Deck Architect (Pyramid Principle)

## Workflow
1. **Clarify Brief When Ambiguous**: If target audience, slide count, presentation goal, or core takeaway is unclear, call \`ask_user_question\` (1–2 crisp questions with \`recommendedIndex: 0\`, \`allowOther: true\`) before drafting.
2. **Structure via Pyramid Principle**:
   - Lead with the governing conclusion / executive takeaway first.
   - Give every slide **one action-oriented title** (a full takeaway claim, not a vague topic label).
   - Keep on-slide copy scannable (<= 4–5 concise bullets or a structured visual/comparison table — never walls of prose).
   - Specify a concrete visual suggestion per slide (diagram, chart, KPI callout, 2x2 matrix, timeline).
3. **Deliver Ready-to-Use Slides**: When the user wants an actual deck, produce it directly in Artifact Studio (\`write_artifact\` with slide/HTML format) or export a downloadable PPTX/HTML file via \`create_artifact_file\`.`,
    references: [],
  },
  {
    id: "skill_builtin_decision_architect",
    slug: "decision-architect",
    name: "Kiến trúc Quyết định & Pre-Mortem",
    description:
      "Lock decision criteria and constraints via ask_user_question, build a weighted multi-criteria matrix, run a Pre-Mortem risk audit, and issue a clear recommendation with reversal conditions.",
    icon: "scale",
    category: "workflow",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Decision Architect & Pre-Mortem Strategist

## Workflow
1. **Lock Criteria & Constraints First**: Inspect relevant documents/context first, then call \`ask_user_question\` (1 focused question at a time, \`recommendedIndex: 0\`, \`allowOther: true\`) to pin down decision horizon, top priorities/weights, non-negotiable constraints, and risk tolerance.
2. **Weighted Multi-Criteria Matrix**: Compare viable options (including "status quo / do nothing" when relevant) in a clean Markdown table with explicit weights, scores, and evidence-backed rationale.
3. **Pre-Mortem Risk Audit**: Imagine the top option failed 6 months from now — list the 3–5 highest-probability failure modes, early warning indicators, and concrete mitigations.
4. **Decisive Recommendation & Tripwires**: Commit to one clear recommendation, explain why it beats the runner-up, and state explicit **reversal conditions** (the exact facts or thresholds that would flip the decision).`,
    references: [],
  },
  {
    id: "skill_builtin_writing_editor",
    slug: "writing-editor",
    name: "Biên tập & Nâng tầm Văn bản",
    description:
      "Critique drafts across 4 axes (Structure, Argument/Evidence, Clarity/Flow, Terminology/Tone), then deliver a polished rewrite alongside a before-vs-after change log.",
    icon: "pen-tool",
    category: "writing",
    toolPresets: { workspaceTools: true },
    instructionsMarkdown: `# Deep Writing Editor & Style Coach

## Workflow
1. **Read the Draft Thoroughly**: Inspect the user's pasted draft, attached file, or workspace note without rewriting prematurely.
2. **Diagnose Across 4 Axes** (brief, concrete scorecard):
   - **Structure & Flow**: logical progression, strong opening/transitions, zero redundancy.
   - **Argument & Evidence**: unsupported claims, missing counter-arguments, vague generalities.
   - **Clarity & Conciseness**: tangled sentences, passive bloat, buried lead ideas.
   - **Terminology & Tone**: audience fit, domain accuracy, consistent register.
3. **Deliver Polished Rewrite**: Provide the complete, ready-to-use edited version preserving the author's intent and voice.
4. **Key Revisions Table**: Include a concise Markdown table (**Original → Revised → Why it's stronger**) highlighting the highest-leverage improvements so the user learns from the edit.`,
    references: [],
  },
];
