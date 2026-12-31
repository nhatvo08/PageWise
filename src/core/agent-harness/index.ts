import { createRegistry } from "../registry";
import {
  evaluatePatternPermission,
  type ApprovalDiffPreview,
  type ExecutionMode,
  type PermissionRule,
} from "./execution-contracts";

export * from "./execution-contracts";
export * from "./context-contracts";
export * from "./subagent-contracts";
export * from "./trace-contracts";

/**
 * Socket 7: Unified Agent Harness Contracts (client-safe).
 * Shared across Reader Chat, Standalone Chat, Course Chat, and UI components.
 *
 * NEVER import `@/db`, `node:fs`, `better-sqlite3`, or `@/features/*\/server` here.
 */

export type ToolRiskLevel = "safe" | "review" | "dangerous";
export type PermissionDecision = "allow" | "ask" | "deny";
export type AutonomyMode = "guided" | "autonomous";

export type WorkspaceDomainId =
  | "documents"
  | "notes"
  | "study_fsrs"
  | "concepts_mastery"
  | "courses"
  | "library_ingestion"
  | "dashboard_sessions"
  | "sandbox"
  | "artifacts"
  | "settings_automation"
  | "navigation_ui";

export interface WorkspaceDomainDescriptor {
  readonly id: WorkspaceDomainId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly keywords: readonly string[];
}

export const WORKSPACE_DOMAIN_CATALOG: readonly WorkspaceDomainDescriptor[] = [
  {
    id: "documents",
    labelVi: "Tài liệu & Đọc",
    labelEn: "Documents & Reader",
    descVi: "Đọc trang, tìm kiếm ngữ nghĩa/chính xác, mục lục, ghi chú trang",
    descEn: "Read units, exact/semantic search, TOC, highlights & annotations",
    keywords: ["page", "trang", "document", "tài liệu", "chương", "chapter", "pdf", "epub", "excerpt", "trích"],
  },
  {
    id: "notes",
    labelVi: "Ghi chú & Canvas",
    labelEn: "Notes & Canvas",
    descVi: "Note Vault, thư mục, liên kết wikilink, nhật ký ngày, bảng Canvas",
    descEn: "Note vault, folders, wikilinks, daily notes, visual canvas",
    keywords: ["note", "ghi chú", "canvas", "vault", "folder", "thư mục", "daily", "nhật ký", "wikilink"],
  },
  {
    id: "study_fsrs",
    labelVi: "Flashcard, Quiz & Mindmap",
    labelEn: "Flashcards, Quizzes & Mindmaps",
    descVi: "Thẻ FSRS, gỡ thẻ khó (leech), quiz, tóm tắt, sửa Mermaid, Feynman",
    descEn: "FSRS flashcards, leech recovery, quizzes, summaries, Mermaid repair, Feynman",
    keywords: [
      "flashcard",
      "thẻ",
      "fsrs",
      "leech",
      "quiz",
      "kiểm tra",
      "mindmap",
      "sơ đồ",
      "mermaid",
      "feynman",
      "tóm tắt",
      "summary",
      "review-mistakes",
      "mistake",
      "mistakes",
      "lỗi sai",
      "hay quên",
    ],
  },
  {
    id: "concepts_mastery",
    labelVi: "Khái niệm & Mastery",
    labelEn: "Concepts & Mastery",
    descVi: "Đồ thị kiến thức, mức thành thạo, calibration κ, lỗi sai nhận thức",
    descEn: "Concept graph, mastery tiers, calibration κ, misconceptions",
    keywords: ["concept", "khái niệm", "mastery", "thành thạo", "misconception", "hiểu nhầm", "lỗi sai", "calibration", "prerequisite", "tiên quyết"],
  },
  {
    id: "courses",
    labelVi: "Khóa học & Thi thử",
    labelEn: "Courses & Exams",
    descVi: "Tạo/sửa khóa học, gắn tài liệu, kế hoạch học, Course Studio, đề thi thử",
    descEn: "Create/update courses, attach docs, study plans, Course Studio, exams",
    keywords: ["course", "khóa học", "môn học", "exam", "kỳ thi", "thi thử", "studio", "syllabus", "kế hoạch"],
  },
  {
    id: "library_ingestion",
    labelVi: "Thư viện, Import & OCR",
    labelEn: "Library, Import & OCR",
    descVi: "Nhập URL/YouTube vào thư viện, tổ chức tag/thư mục, bookmark, TOC, OCR PDF",
    descEn: "Import URL/YouTube, bulk organize tags/folders, bookmarks, TOC, PDF OCR",
    keywords: ["library", "thư viện", "import", "nhập", "youtube", "url", "bookmark", "đánh dấu", "toc", "mục lục", "ocr", "tag", "nhãn"],
  },
  {
    id: "dashboard_sessions",
    labelVi: "Dashboard & Phiên học",
    labelEn: "Dashboard & Study Sessions",
    descVi: "KPI, chuỗi ngày học, điểm yếu, phiên học hướng dẫn mỗi ngày & triage",
    descEn: "KPIs, streaks, weak spots, daily guided study sessions & review triage",
    keywords: ["dashboard", "tổng quan", "streak", "chuỗi", "study session", "phiên học", "hôm nay", "today", "triage", "weak", "điểm yếu", "plan", "lịch học"],
  },
  {
    id: "sandbox",
    labelVi: "Sandbox Code & SQL",
    labelEn: "Code & SQL Sandbox",
    descVi: "Hệ tệp Sandbox, Python Pyodide, JS/TS, SQLite dữ liệu, Live Web Preview, Local",
    descEn: "Sandbox files, Pyodide Python, JS/TS, SQLite analytics, Web Preview, Local",
    keywords: ["sandbox", "code", "python", "javascript", "typescript", "sql", "csv", "excel", "chart", "biểu đồ", "plot", "preview", "html", "react", "script", "terminal"],
  },
  {
    id: "artifacts",
    labelVi: "Artifact & Office Studio",
    labelEn: "Artifact & Office Studio",
    descVi: "Tạo/sửa Word (.docx), Excel (.xlsx), Slide (.pptx), tài liệu & tệp tải về",
    descEn: "Create/edit Word (.docx), Excel (.xlsx), Slides (.pptx), downloadable artifacts",
    keywords: ["artifact", "docx", "word", "xlsx", "excel", "pptx", "slide", "powerpoint", "pdf", "export", "xuất file", "báo cáo", "report"],
  },
  {
    id: "settings_automation",
    labelVi: "Cài đặt & Tự động hóa",
    labelEn: "Settings & Automation",
    descVi: "Xem cấu hình, chuyển Settings Profile, AI providers, lịch briefing định kỳ",
    descEn: "Inspect settings, switch profiles, AI providers, scheduled workflows",
    keywords: [
      "setting",
      "cài đặt",
      "profile",
      "cấu hình",
      "schedule",
      "lịch",
      "briefing",
      "định kỳ",
      "provider",
      "model",
      "workflow",
      "tự động",
      "extension",
      "plugin",
      "tool",
      "công cụ",
      "command",
      "lệnh",
      "hook",
      "skill",
    ],
  },
  {
    id: "navigation_ui",
    labelVi: "Điều hướng & UI",
    labelEn: "Navigation & UI",
    descVi: "Mở trang, chuyển tab Studio, nhảy đoạn trích, mở ôn tập trực tiếp",
    descEn: "Open workspace pages, switch Studio tabs, jump to passages, start review",
    keywords: ["open", "mở", "chuyển đến", "navigate", "go to", "đi tới", "tab", "trang", "view", "xem"],
  },
];

export interface ToolRiskDescriptor {
  readonly id: string;
  readonly toolName: string;
  readonly riskLevel: ToolRiskLevel;
  readonly description?: string;
}

export interface ToolPermissionPolicy {
  /** 4-tier execution mode ("ask" | "plan" | "guided" | "autonomous"). */
  executionMode?: ExecutionMode;
  /** Legacy session-level autonomy mode ("guided" vs "autonomous"). */
  autonomyMode?: AutonomyMode;
  /** Session-level auto-approve mode for non-dangerous tools. */
  autoApproveSafeWrites?: boolean;
  /** Tool names explicitly approved for the rest of the session. */
  alwaysAllowTools?: string[];
  /** Tool names explicitly denied for the session. */
  deniedTools?: string[];
  /** Scoped pattern permission rules (`tool(argPattern)`). */
  permissionRules?: PermissionRule[];
  /** Workspace domains explicitly disabled by the user for this session. */
  disabledDomains?: WorkspaceDomainId[];
}

export interface ContextBudgetSnapshot {
  contextWindow: number;
  systemTokens: number;
  memoryTokens: number;
  ragTokens: number;
  historyTokens: number;
  toolOutputTokens: number;
  totalEstimatedTokens: number;
  utilizationRatio: number;
  compacted?: boolean;
  offloadedOutputs?: number;
  staticPrefixHash?: string;
  cacheReadTokens?: number;
  microCompactedCalls?: number;
}

export interface PendingApprovalItem {
  id: string;
  toolCallId: string;
  toolName: string;
  label: string;
  riskLevel: ToolRiskLevel;
  args?: Record<string, unknown>;
  summary?: string;
  diffPreview?: ApprovalDiffPreview;
  stepIndex: number;
}

export interface SubAgentToolTrace {
  toolName: string;
  label?: string;
  status: "running" | "done" | "error";
}

export interface SubAgentProgressEvent {
  subagentId: string;
  batchId?: string;
  role: string;
  status: "running" | "done" | "error";
  summary?: string;
  activeTool?: string;
  toolCalls?: SubAgentToolTrace[];
  durationMs?: number;
  stepIndex?: number;
}

export interface HarnessToolCallRecord {
  toolCallId: string;
  toolName: string;
  argsFingerprint: string;
  stepIndex: number;
  ok: boolean;
  durationMs: number;
}

export interface HarnessLoopState {
  stepIndex: number;
  maxSteps: number;
  consecutiveErrors: number;
  doomLoopTripped: boolean;
  pausedForApproval: boolean;
  pendingApprovals: PendingApprovalItem[];
  toolHistory: HarnessToolCallRecord[];
  budgetSnapshot?: ContextBudgetSnapshot;
  activatedDomains?: WorkspaceDomainId[];
  dynamicActiveTools?: string[];
  compactedMidRun?: boolean;
}

export interface HarnessMiddleware {
  readonly id: string;
  readonly order?: number;
  beforeStep?: (ctx: {
    stepIndex: number;
    maxSteps: number;
    state: HarnessLoopState;
  }) => void | Promise<void>;
  beforeTool?: (ctx: {
    toolName: string;
    toolCallId: string;
    args: unknown;
    stepIndex: number;
    state: HarnessLoopState;
  }) => { block?: boolean; reason?: string } | void | Promise<{ block?: boolean; reason?: string } | void>;
  afterTool?: (ctx: {
    toolName: string;
    toolCallId: string;
    args: unknown;
    output: unknown;
    durationMs: number;
    stepIndex: number;
    state: HarnessLoopState;
  }) => unknown | Promise<unknown>;
  onStepFinish?: (ctx: {
    stepIndex: number;
    finishReason?: string;
    state: HarnessLoopState;
  }) => void | Promise<void>;
}

export const toolRiskRegistry = createRegistry<ToolRiskDescriptor>("tool-risk");
export const harnessMiddlewareRegistry =
  createRegistry<HarnessMiddleware>("harness-middleware");

const DANGEROUS_TOOL_PATTERNS = [
  /^propose_delete_/i,
  /^delete_/i,
  /^remove_/i,
  /^apply_settings_profile$/i,
  /^sandbox_run_local_command$/i,
];

const REVIEW_TOOL_PATTERNS = [
  /^propose_/i,
  /^run_workspace_js$/i,
  /^run_workspace_python$/i,
  /^code_execution$/i,
  /^code_interpreter$/i,
  /^create_artifact_file$/i,
  /^write_artifact$/i,
  /^create_course$/i,
  /^update_course$/i,
  /^set_course_documents$/i,
  /^import_library_url$/i,
  /^refresh_web_document$/i,
  /^bulk_organize_documents$/i,
  /^create_document_bookmark$/i,
  /^redetect_document_toc$/i,
  /^ocr_document_page$/i,
  /^create_concept$/i,
  /^update_concept$/i,
  /^seed_concepts_from_toc$/i,
  /^record_misconception$/i,
  /^resolve_misconception$/i,
  /^link_course_concepts$/i,
  /^create_study_session$/i,
  /^unbury_flashcards$/i,
  /^unsuspend_leech_flashcards$/i,
  /^repair_mindmap_mermaid$/i,
  /^create_scheduled_workflow$/i,
  /^toggle_scheduled_workflow$/i,
  /^apply_subagent_diff$/i,
];

/**
 * Resolves the risk tier for any tool name.
 * Checks explicit `toolRiskRegistry` entries first, then falls back to safe naming conventions.
 */
export function resolveToolRiskLevel(
  toolName: string,
  registry = toolRiskRegistry
): ToolRiskLevel {
  const registered = registry.list().find((d) => d.toolName === toolName);
  if (registered) return registered.riskLevel;

  if (DANGEROUS_TOOL_PATTERNS.some((re) => re.test(toolName))) {
    return "dangerous";
  }
  if (REVIEW_TOOL_PATTERNS.some((re) => re.test(toolName))) {
    return "review";
  }
  return "safe";
}

/**
 * Evaluates whether a tool invocation is allowed, requires approval, or is denied
 * under the active session permission policy (and optional pattern rules / tool args).
 */
export function evaluateToolPermission(
  toolName: string,
  policy?: ToolPermissionPolicy,
  registry = toolRiskRegistry,
  toolArgs?: unknown
): { decision: PermissionDecision; riskLevel: ToolRiskLevel; matchedRuleId?: string; reason?: string } {
  const riskLevel = resolveToolRiskLevel(toolName, registry);
  return evaluatePatternPermission({
    toolName,
    toolArgs,
    riskLevel,
    policy,
    registry,
  });
}
