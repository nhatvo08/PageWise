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
];
