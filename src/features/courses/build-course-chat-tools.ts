import type { ToolSet } from "ai";
import { prepareTurn } from "@/features/chat-extensions/server";
import {
  buildAgentResearchTools,
  buildChatPluginRuntime,
  buildExternalMcpTools,
  buildFullWorkspaceDomainTools,
  buildNoteTools,
  buildSlashCommandDirectivesBlock,
  buildWorkspaceBridgeTools,
  buildWorkspaceHarnessPromptHint,
  buildWorkspaceSandboxTool,
  filterToolsByDisabledDomains,
  inferIntentDomains,
  registeredArtifactTools,
  shapeToolsForModel,
  type ChatAttachmentItem,
  type ChatRuntimeOptions,
} from "@/features/chat/server";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import { buildWebSearchGuidanceBlock } from "@/lib/ai/web-search";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";
import { buildCourseAgentTools } from "./course-agent-tools";
import type { CourseCitationRegistry } from "./course-citation-registry";
import type { CourseDetail } from "./schemas";

export interface BuildCourseChatToolsArgs {
  course: CourseDetail;
  targetDocIds: string[];
  citationRegistry: CourseCitationRegistry;
  providerCfg: ResolvedProviderConfig;
  runtimeOpts: ChatRuntimeOptions;
  deepResearch: boolean;
  webEnabled: boolean;
  sessionId?: string;
  message: string;
  locale: "vi" | "en";
  providerId?: string;
  parsedImage: ParsedImageDataUrl | null;
  attachments: ChatAttachmentItem[];
  turn: Awaited<ReturnType<typeof prepareTurn>>;
}

export async function buildCourseChatTools(args: BuildCourseChatToolsArgs) {
  const {
    course,
    targetDocIds,
    citationRegistry,
    runtimeOpts,
    sessionId,
    message,
    locale,
    providerId,
    turn,
  } = args;

  const {
    caps, allowAgenticTools, effectiveWebSearch, effectiveUrlContext, nativeToolsResult,
    nativeToolsFallback, extensionTools, skillsSummaryBlock, priorityTools, extensions, slashDirectives,
  } = await resolveCourseToolRuntime(args);

  const canAttachArtifacts =
    allowAgenticTools ||
    !nativeToolsResult.hasProviderDefinedTools ||
    caps.supportsMixedProviderAndCustomTools;

  const combinedTools: ToolSet = {
    ...nativeToolsResult.tools,
    ...(canAttachArtifacts && sessionId
      ? await registeredArtifactTools({ locale, sessionId, existingRows: [] })
      : {}),
    ...(allowAgenticTools
      ? {
          ...buildCourseAgentTools({
            course,
            targetDocIds,
            citationRegistry,
            locale,
            providerId,
            allowWrites: true,
          }),
          ...buildNoteTools({ locale, read: true, write: true }),
          ...buildWorkspaceBridgeTools({
            locale,
            providerId,
            allowLibrary: true,
            allowCourses: false,
            allowWrites: true,
            allowStudioUiControl: false,
          }),
          ...buildAgentResearchTools({
            locale,
            allowUrlFetch: Boolean(effectiveUrlContext || effectiveWebSearch),
          }),
          ...buildFullWorkspaceDomainTools({
            locale,
            courseId: course.id,
            providerId,
            allowWrites: true,
            disabledDomains: runtimeOpts.disabledDomains,
          }),
          ...extensionTools,
        }
      : {}),
    ...((allowAgenticTools || runtimeOpts.codeExecution) && sessionId
      ? buildWorkspaceSandboxTool({ sessionId, projectId: null, locale })
      : {}),
  };

  const filteredCourseTools = filterToolsByDisabledDomains(
    combinedTools,
    runtimeOpts.disabledDomains
  );

  const shaped = shapeToolsForModel(
    Object.keys(filteredCourseTools).length > 0 ? turn.selectTools(filteredCourseTools) : undefined,
    caps,
    {
      maxTools: 120,
      priorityTools: [
        ...priorityTools,
        "search_course_semantic",
        "search_course_exact",
        "read_course_source_units",
        "compare_sources_on_topic",
        "list_course_sources_and_outlines",
        "list_and_read_course_studio",
        "inspect_course_mastery_and_weakspots",
        "propose_course_studio_artifact",
        "propose_course_flashcards",
      ],
    }
  );

  const activatedDomains = inferIntentDomains({
    userRequest: message,
    surface: "course",
    disabledDomains: runtimeOpts.disabledDomains,
  });
  const autonomyMode =
    runtimeOpts.autonomyMode ??
    (runtimeOpts.autoApproveSafeWrites ? "autonomous" : "guided");
  const harnessHint = allowAgenticTools
    ? buildWorkspaceHarnessPromptHint({
        locale,
        autonomyMode,
        activatedDomains,
        totalToolCount: Object.keys(filteredCourseTools).length,
      })
    : "";

  const isVi = locale === "vi";
  const toolsHintBlock =
    (allowAgenticTools
      ? isVi
        ? `\n\nCÔNG CỤ AGENT KHÓA HỌC CHỦ ĐỘNG:
- Nếu các đoạn trích ban đầu chưa đủ sâu, thiếu chi tiết định lượng/công thức/định nghĩa gốc hoặc cần đối chiếu nhiều tài liệu, BẮT BUỘC gọi công cụ trước khi trả lời: list_course_sources_and_outlines, search_course_semantic, search_course_exact, read_course_source_units, compare_sources_on_topic.
- Mọi đoạn văn đọc thêm từ công cụ đều được cấp số [n] ổn định — hãy trích dẫn [n] ngay sau khẳng định tương ứng.
- Tra cứu tiến độ học tập & lỗ hổng với inspect_course_mastery_and_weakspots; tìm kiếm, liệt kê và đọc đầy đủ tài liệu trong Studio Học liệu (ghi chú, study guide, briefing, FAQ, slide deck, bảng dữ liệu, mindmap, timeline, podcast audio, báo cáo...) bằng list_and_read_course_studio (hỗ trợ query, kind và offset cho tài liệu dài).
- Điều hướng UI mượt mà khi người dùng yêu cầu xem tài liệu hoặc mở bảng Studio bằng open_course_source_passage và open_course_studio_panel.
- Khi được yêu cầu tạo Study Guide, Briefing, FAQ, Bảng so sánh, Mindmap, Flashcards hoặc cập nhật kế hoạch học, gọi propose_course_studio_artifact / propose_course_flashcards / propose_update_course_study_plan để hiển thị thẻ duyệt 1 chạm (chỉ báo đang chờ duyệt, không nói đã lưu xong).
- Với câu hỏi tổng hợp nhiều nguồn (≥ 3 tài liệu) hoặc Deep Research, có thể dùng update_task_plan và delegate_subagent để phân tích song song các nguồn rồi tổng hợp.`
        : `\n\nACTIVE COURSE AGENT TOOLS:
- If the initial excerpts are insufficient, miss exact formulas/definitions, or require cross-source comparison, ALWAYS call tools before answering: list_course_sources_and_outlines, search_course_semantic, search_course_exact, read_course_source_units, compare_sources_on_topic.
- Every passage read by tools receives a stable [n] citation index — cite [n] inline right after the claim it supports.
- Check learner progress & weak spots via inspect_course_mastery_and_weakspots; search, list, and read full content of any Course Studio item (notes, study guides, briefings, FAQs, slide decks, data tables, mindmaps, timelines, audio transcripts, reports) via list_and_read_course_studio (supports query, kind, and offset for long items).
- Navigate UI when asked to view a source passage or Studio view via open_course_source_passage and open_course_studio_panel.
- To create a Study Guide, Briefing, FAQ, Comparison, Mindmap, Flashcards, or update the Study Plan, call propose_course_studio_artifact / propose_course_flashcards / propose_update_course_study_plan to show a 1-click approval card (say awaiting approval, never claim it is already saved).
- For complex multi-source synthesis or Deep Research, use update_task_plan and delegate_subagent to analyze sources in parallel.`
      : "") +
    (effectiveWebSearch || effectiveUrlContext
      ? buildWebSearchGuidanceBlock(locale, { isCourseChat: true })
      : "") +
    harnessHint +
    (skillsSummaryBlock ? `\n\n${skillsSummaryBlock}` : "") +
    (slashDirectives.block ? `\n\n${slashDirectives.block}` : "") +
    (nativeToolsFallback
      ? isVi
        ? "\nLƯU Ý: Model này không hỗ trợ trộn công cụ native với công cụ khóa học nên web/code đang dùng công cụ thay thế an toàn của PageWise."
        : "\nNOTE: This model cannot mix native tools with course tools, so web/code use PageWise safe fallback tools."
      : "");

  return {
    caps,
    allowAgenticTools,
    tools: shaped.tools,
    hasTools: Boolean(shaped.tools && Object.keys(shaped.tools).length > 0),
    extensions,
    warnings: nativeToolsResult.warnings,
    toolsHintBlock,
  };
}

async function resolveCourseToolRuntime(args: BuildCourseChatToolsArgs) {
  const {
    providerCfg, message, locale, deepResearch, runtimeOpts, webEnabled, turn, parsedImage, attachments, sessionId,
  } = args;
  const caps = resolveModelCapabilities({
    providerType: providerCfg.providerType,
    model: providerCfg.model,
    baseUrl: providerCfg.baseUrl,
    options: providerCfg.options,
  });

  const preSlash = buildSlashCommandDirectivesBlock({
    userRequest: message,
    locale,
    surface: "course",
  });
  const allowAgenticTools =
    deepResearch || preSlash.requiresTools || runtimeOpts.agenticTools !== false;
  const effectiveWebSearch = Boolean(
    webEnabled || runtimeOpts.webSearch || preSlash.runtimePatch.webSearch
  );
  const effectiveUrlContext = Boolean(
    webEnabled || runtimeOpts.urlContext || preSlash.runtimePatch.urlContext
  );
  const nativeToolFlags = {
    webSearch: effectiveWebSearch,
    urlContext: effectiveUrlContext,
    codeExecution: Boolean(
      runtimeOpts.codeExecution || preSlash.runtimePatch.codeExecution
    ),
  };

  let nativeToolsResult = buildNativeProviderTools(providerCfg, nativeToolFlags, locale);
  let nativeToolsFallback = false;
  if (
    allowAgenticTools &&
    nativeToolsResult.hasProviderDefinedTools &&
    !caps.supportsMixedProviderAndCustomTools
  ) {
    nativeToolsResult = buildNativeProviderTools(
      providerCfg,
      { ...nativeToolFlags, allowProviderDefined: false },
      locale
    );
    nativeToolsFallback = true;
  }

  const { tools: extensionTools, activeSkillSlugs, skillsSummaryBlock, priorityTools, extensions } =
    await buildChatPluginRuntime({
      turn,
      fileKinds: [
        ...(parsedImage ? ["image"] : []),
        ...attachments.flatMap((f) => [f.kind, f.name.split(".").pop()?.toLowerCase() ?? ""]),
      ],
      surface: "standalone",
      sessionId,
      userRequest: message,
      locale,
      allowTools: allowAgenticTools && caps.supportsFunctionCalling,
      mcp: allowAgenticTools && caps.supportsFunctionCalling ? await buildExternalMcpTools() : {},
    });
  const slashDirectives = buildSlashCommandDirectivesBlock({
    userRequest: message,
    locale,
    surface: "course",
    activeSkillSlugs,
  });
  return {
    caps, allowAgenticTools, effectiveWebSearch, effectiveUrlContext, nativeToolsResult,
    nativeToolsFallback, extensionTools, skillsSummaryBlock, priorityTools, extensions, slashDirectives,
  };
}
