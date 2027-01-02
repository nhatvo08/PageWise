import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  WORKSPACE_DOMAIN_CATALOG,
  type AutonomyMode,
  type ChatSurface,
  type WorkspaceDomainId,
} from "@/core";
import { buildConceptsDomainTools } from "../workspace-domains/concepts-domain-tools";
import { buildCoursesLifecycleDomainTools } from "../workspace-domains/courses-lifecycle-domain-tools";
import { buildDashboardStudyDomainTools } from "../workspace-domains/dashboard-study-domain-tools";
import { buildLearningToolsDomainTools } from "../workspace-domains/learning-tools-domain-tools";
import { buildLibraryIngestionDomainTools } from "../workspace-domains/library-ingestion-domain-tools";
import { buildNavigationUiDomainTools } from "../workspace-domains/navigation-ui-domain-tools";
import { buildSettingsAutomationDomainTools } from "../workspace-domains/settings-automation-domain-tools";

export const DIRECT_MUTATION_REVIEW_TOOLS = new Set<string>([
  "create_course",
  "update_course",
  "set_course_documents",
  "import_library_url",
  "refresh_web_document",
  "bulk_organize_documents",
  "create_document_bookmark",
  "redetect_document_toc",
  "ocr_document_page",
  "create_concept",
  "update_concept",
  "seed_concepts_from_toc",
  "record_misconception",
  "resolve_misconception",
  "link_course_concepts",
  "create_study_session",
  "unbury_flashcards",
  "unsuspend_leech_flashcards",
  "repair_mindmap_mermaid",
  "create_scheduled_workflow",
  "toggle_scheduled_workflow",
]);

export function classifyToolDomain(toolName: string): WorkspaceDomainId {
  if (/^(?:sandbox_|run_workspace_|code_execution$|code_interpreter$)/.test(toolName)) {
    return "sandbox";
  }
  if (/^(?:read_artifact$|write_artifact$|create_artifact_file$)/.test(toolName)) {
    return "artifacts";
  }
  if (/^(?:navigate_workspace_route$|open_studio_tab$|open_note_in_studio$|launch_remedial_quiz$|start_flashcard_review$|open_course_)/.test(toolName)) {
    return "navigation_ui";
  }
  if (/concept|mastery|misconception/.test(toolName)) {
    return "concepts_mastery";
  }
  if (/dashboard|daily_guided|study_launcher|study_session/.test(toolName)) {
    return "dashboard_sessions";
  }
  if (/course/.test(toolName)) {
    return "courses";
  }
  if (/flashcard|quiz|mindmap|summary|summaries|feynman|fsrs|learning_mistakes/.test(toolName)) {
    return "study_fsrs";
  }
  if (/note|vault|canvas|folder|daily_note/.test(toolName)) {
    return "notes";
  }
  if (/library|bookmark|toc|ocr|import_library_url|refresh_web_document|bulk_organize_documents/.test(toolName)) {
    return "library_ingestion";
  }
  if (
    /setting|provider|scheduled_workflow|profile/.test(toolName) ||
    /^(?:inspect_chat_extensions$|test_custom_tool_draft$|propose_upsert_)/.test(toolName)
  ) {
    return "settings_automation";
  }
  return "documents";
}

export function inferExplicitIntentDomains(args: {
  userRequest: string;
  disabledDomains?: readonly WorkspaceDomainId[];
}): WorkspaceDomainId[] {
  const disabled = new Set<WorkspaceDomainId>(args.disabledDomains ?? []);
  const matched: WorkspaceDomainId[] = [];
  const lower = (args.userRequest || "").toLowerCase();
  if (!lower.trim()) return matched;
  for (const desc of WORKSPACE_DOMAIN_CATALOG) {
    if (disabled.has(desc.id)) continue;
    if (desc.keywords.some((kw) => lower.includes(kw))) {
      matched.push(desc.id);
    }
  }
  return matched;
}

export function inferIntentDomains(args: {
  userRequest: string;
  surface: ChatSurface;
  disabledDomains?: readonly WorkspaceDomainId[];
}): WorkspaceDomainId[] {
  const disabled = new Set<WorkspaceDomainId>(args.disabledDomains ?? []);
  const active = new Set<WorkspaceDomainId>();

  const defaultsBySurface: Record<ChatSurface, WorkspaceDomainId[]> = {
    reader: ["documents", "notes", "study_fsrs", "navigation_ui"],
    standalone: ["documents", "notes", "dashboard_sessions", "artifacts", "navigation_ui"],
    course: ["courses", "documents", "study_fsrs", "concepts_mastery", "navigation_ui"],
  };
  for (const d of defaultsBySurface[args.surface] ?? defaultsBySurface.standalone) {
    if (!disabled.has(d)) active.add(d);
  }

  for (const d of inferExplicitIntentDomains(args)) {
    active.add(d);
  }
  return Array.from(active);
}

export interface FullWorkspaceDomainToolsContext {
  locale: "vi" | "en";
  documentId?: string;
  courseId?: string;
  providerId?: string;
  allowWrites?: boolean;
  disabledDomains?: readonly WorkspaceDomainId[];
}

export function buildFullWorkspaceDomainTools(
  ctx: FullWorkspaceDomainToolsContext
): ToolSet {
  const disabled = new Set<WorkspaceDomainId>(ctx.disabledDomains ?? []);
  const allowWrites = ctx.allowWrites !== false;
  const assembled: ToolSet = {};

  if (!disabled.has("concepts_mastery")) {
    Object.assign(
      assembled,
      buildConceptsDomainTools({
        locale: ctx.locale,
        documentId: ctx.documentId,
        courseId: ctx.courseId,
        allowWrites,
      })
    );
  }
  if (!disabled.has("dashboard_sessions")) {
    Object.assign(
      assembled,
      buildDashboardStudyDomainTools({ locale: ctx.locale, allowWrites })
    );
  }
  if (!disabled.has("library_ingestion")) {
    Object.assign(
      assembled,
      buildLibraryIngestionDomainTools({
        locale: ctx.locale,
        documentId: ctx.documentId,
        providerId: ctx.providerId,
        allowWrites,
      })
    );
  }
  if (!disabled.has("courses")) {
    Object.assign(
      assembled,
      buildCoursesLifecycleDomainTools({
        locale: ctx.locale,
        courseId: ctx.courseId,
        allowWrites,
      })
    );
  }
  if (!disabled.has("study_fsrs")) {
    Object.assign(
      assembled,
      buildLearningToolsDomainTools({
        locale: ctx.locale,
        documentId: ctx.documentId,
        courseId: ctx.courseId,
        allowWrites,
      })
    );
  }
  if (!disabled.has("settings_automation")) {
    Object.assign(
      assembled,
      buildSettingsAutomationDomainTools({ locale: ctx.locale, allowWrites })
    );
  }
  if (!disabled.has("navigation_ui")) {
    Object.assign(assembled, buildNavigationUiDomainTools(ctx.locale));
  }

  return assembled;
}

export function filterToolsByDisabledDomains(
  tools: ToolSet,
  disabledDomains?: readonly WorkspaceDomainId[]
): ToolSet {
  if (!disabledDomains || disabledDomains.length === 0) return tools;
  const disabled = new Set<WorkspaceDomainId>(disabledDomains);
  const filtered: ToolSet = {};
  for (const [name, def] of Object.entries(tools)) {
    if (
      name === "discover_workspace_tools" ||
      name === "read_tool_output" ||
      name === "update_task_plan" ||
      name === "delegate_subagent" ||
      name === "delegate_subagents"
    ) {
      filtered[name] = def;
      continue;
    }
    if (!disabled.has(classifyToolDomain(name))) {
      filtered[name] = def;
    }
  }
  return filtered;
}

const ALWAYS_ACTIVE_META_TOOLS = new Set([
  "discover_workspace_tools",
  "read_tool_output",
  "update_task_plan",
  "delegate_subagent",
  "delegate_subagents",
  "remember_user_fact",
  "search_user_memory",
  "web_search",
  "google_search",
  "fetch_web_url",
  "fetch_multiple_urls",
  "url_context",
  "web_fetch",
  "load_skill",
  "read_skill_reference",
]);

export function resolveInitialActiveToolNames(args: {
  allTools: ToolSet;
  activatedDomains: readonly WorkspaceDomainId[];
  explicitDomains?: readonly WorkspaceDomainId[];
  priorityTools?: readonly string[];
  maxInitial?: number;
}): string[] {
  const domainSet = new Set<WorkspaceDomainId>(args.activatedDomains);
  const explicitSet = new Set<WorkspaceDomainId>(args.explicitDomains ?? []);
  const prioritySet = new Set<string>(args.priorityTools ?? []);
  const maxInitial = Math.max(12, args.maxInitial ?? 34);
  const chosen: string[] = [];

  for (const name of Object.keys(args.allTools)) {
    const isUserExtension = /^(?:custom_|plugin_|mcp_)/.test(name);
    if (
      ALWAYS_ACTIVE_META_TOOLS.has(name) ||
      prioritySet.has(name) ||
      isUserExtension ||
      domainSet.has(classifyToolDomain(name))
    ) {
      chosen.push(name);
    }
  }

  if (chosen.length <= maxInitial) return chosen;
  // Ensure meta tools, user extensions, and explicitly requested domains stay first when capped
  const sorted = [...chosen].sort((a, b) => {
    const score = (n: string) => {
      if (n === "discover_workspace_tools") return 0;
      if (ALWAYS_ACTIVE_META_TOOLS.has(n)) return 1;
      if (prioritySet.has(n) || /^(?:custom_|plugin_|mcp_)/.test(n)) return 2;
      if (explicitSet.has(classifyToolDomain(n))) return 3;
      return 4;
    };
    return score(a) - score(b);
  });
  return sorted.slice(0, maxInitial);
}

export function buildDiscoverWorkspaceToolsTool(args: {
  allTools: ToolSet;
  locale: "vi" | "en";
  onActivate: (toolNames: string[], domains: WorkspaceDomainId[]) => void;
}) {
  const isVi = args.locale === "vi";
  return {
    discover_workspace_tools: tool({
      description: isVi
        ? "Tìm kiếm và kích hoạt động thêm công cụ thuộc bất kỳ domain nào trong 100% workspace PageWise (documents, notes, study_fsrs, concepts_mastery, courses, library_ingestion, dashboard_sessions, sandbox, artifacts, settings_automation, navigation_ui) ngay giữa vòng chạy."
        : "Search and dynamically activate tools from any domain across 100% of the PageWise workspace (documents, notes, study_fsrs, concepts_mastery, courses, library_ingestion, dashboard_sessions, sandbox, artifacts, settings_automation, navigation_ui) mid-run.",
      inputSchema: z.object({
        query: z.string().max(160).optional(),
        domains: z
          .array(
            z.enum([
              "documents",
              "notes",
              "study_fsrs",
              "concepts_mastery",
              "courses",
              "library_ingestion",
              "dashboard_sessions",
              "sandbox",
              "artifacts",
              "settings_automation",
              "navigation_ui",
            ])
          )
          .max(6)
          .optional(),
        activate: z.boolean().optional().default(true),
      }),
      execute: async ({ query, domains, activate }) => {
        const q = (query ?? "").trim().toLowerCase();
        const domainFilter = domains && domains.length > 0 ? new Set<WorkspaceDomainId>(domains) : null;
        const matched: Array<{ name: string; domain: WorkspaceDomainId; description: string }> = [];

        for (const [name, raw] of Object.entries(args.allTools)) {
          if (name === "discover_workspace_tools") continue;
          const domain = classifyToolDomain(name);
          const desc =
            raw && typeof raw === "object" && "description" in raw && typeof raw.description === "string"
              ? raw.description
              : "";
          if (domainFilter && !domainFilter.has(domain)) continue;
          if (
            q &&
            !name.toLowerCase().includes(q) &&
            !desc.toLowerCase().includes(q) &&
            !domain.includes(q)
          ) {
            continue;
          }
          matched.push({ name, domain, description: desc.slice(0, 140) });
        }

        const limited = matched.slice(0, 24);
        const matchedNames = limited.map((m) => m.name);
        const matchedDomains = Array.from(new Set(limited.map((m) => m.domain)));
        if (activate !== false && matchedNames.length > 0) {
          args.onActivate(matchedNames, matchedDomains);
        }

        return {
          ok: true,
          activated: activate !== false,
          matchedCount: matched.length,
          activatedTools: matchedNames,
          domains: matchedDomains,
          tools: limited,
          availableDomains: WORKSPACE_DOMAIN_CATALOG.map((d) => ({
            id: d.id,
            label: isVi ? d.labelVi : d.labelEn,
          })),
          summary: isVi
            ? `Đã kích hoạt ${matchedNames.length} công cụ (${matchedDomains.join(", ") || "all"})`
            : `Activated ${matchedNames.length} tool(s) (${matchedDomains.join(", ") || "all"})`,
        };
      },
    }),
  };
}

export function buildWorkspaceHarnessPromptHint(args: {
  locale: "vi" | "en";
  autonomyMode: AutonomyMode;
  activatedDomains: readonly WorkspaceDomainId[];
  totalToolCount: number;
}): string {
  const activeList = args.activatedDomains.join(", ");
  if (args.locale === "vi") {
    return `\n\nHỆ SINH THÁI WORKSPACE HARNESS (100% WORKSPACE — 11 DOMAINS):
- Hiện có ${args.totalToolCount} công cụ toàn hệ thống. Nhóm domain đang kích hoạt sẵn: [${activeList}].
- **Mở khóa động toàn hệ sinh thái**: Khi nhiệm vụ chạm bất kỳ domain chưa bật sẵn (\`documents\`, \`notes\`, \`study_fsrs\`, \`concepts_mastery\`, \`courses\`, \`library_ingestion\`, \`dashboard_sessions\`, \`sandbox\`, \`artifacts\`, \`settings_automation\`, \`navigation_ui\`), hãy chủ động gọi \`discover_workspace_tools\` để kích hoạt ngay bước kế tiếp thay vì nói không có công cụ.
- **Khai thác & Kiểm chứng chủ động**: Đối chiếu chéo thư viện, Notes Vault/Canvas, tiến độ Mastery/lỗi sai học tập và Memory khi liên quan; ưu tiên dùng Sandbox (\`run_workspace_python\`/\`run_workspace_js\`/\`sandbox_run_sql\`) để xác minh toán học/dữ liệu/code; với tác vụ ≥3 bước dùng \`update_task_plan\` và phân tích ≥3 nguồn/nhánh độc lập dùng \`delegate_subagents\` hoặc \`invoke_subagent\`.
- **Vòng lặp Tri thức & Chế độ Tự chủ (${args.autonomyMode === "autonomous" ? "Tự chủ / Autonomous" : "Cân bằng / Guided"})**: Chủ động gọi công cụ đề xuất ghi (\`propose_*\`, \`write_artifact\`, \`record_misconception\`, \`create_concept\`) khi tạo ra sản phẩm tri thức bền vững có giá trị rõ ràng; luôn nêu rõ đang chờ người dùng duyệt 1 chạm (không báo đã lưu trước khi duyệt). Các thao tác xóa/cài đặt nhạy cảm/lệnh Local luôn chờ duyệt và tự thực thi + tự tiếp tục sau khi duyệt. Dùng \`navigate_workspace_route\` khi người dùng muốn mở trang PageWise bất kỳ.`;
  }
  return `\n\nWORKSPACE HARNESS ECOSYSTEM (100% WORKSPACE REACH — 11 DOMAINS):
- ${args.totalToolCount} workspace tools are available. Pre-activated domains: [${activeList}].
- **Dynamic 100% Unlock**: Whenever a task touches an inactive domain (\`documents\`, \`notes\`, \`study_fsrs\`, \`concepts_mastery\`, \`courses\`, \`library_ingestion\`, \`dashboard_sessions\`, \`sandbox\`, \`artifacts\`, \`settings_automation\`, \`navigation_ui\`), proactively call \`discover_workspace_tools\` to unlock it on the next step instead of claiming lack of access.
- **Proactive Research & Verification**: Cross-check library sources, Notes Vault/Canvas, Mastery/learning mistakes, and Memory when relevant; prefer Sandbox (\`run_workspace_python\`/\`run_workspace_js\`/\`sandbox_run_sql\`) to verify math, data, and code instead of guessing; use \`update_task_plan\` for ≥3-step goals and \`delegate_subagents\`/\`invoke_subagent\` in parallel for ≥3 sources or independent branches.
- **Knowledge Loop & Autonomy (${args.autonomyMode === "autonomous" ? "Autonomous" : "Guided"})**: Proactively invoke write proposals (\`propose_*\`, \`write_artifact\`, \`record_misconception\`, \`create_concept\`) when producing clear durable knowledge deliverables; state clearly they await 1-click approval (never claim saved beforehand). Destructive actions, sensitive settings changes, and Local OS commands always pause for approval and auto-execute + auto-resume once approved. Use \`navigate_workspace_route\` to open any internal PageWise page.`;
}
