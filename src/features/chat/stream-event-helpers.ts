import type {
  ChatActionCardPart,
  ChatCodeExecutionPart,
  ChatMessagePart,
  ChatToolInvocationPart,
  ChatWebSource,
} from "./types";

const TOOL_LABELS_VI: Record<string, string> = {
  read_document_units: "Đọc nội dung trang tài liệu",
  search_document_exact: "Tìm kiếm chính xác trong tài liệu",
  search_document_semantic: "Tra cứu ngữ nghĩa toàn tài liệu",
  get_document_outline: "Đọc mục lục tài liệu",
  read_user_annotations: "Đọc ghi chú & highlight của bạn",
  navigate_viewer_to_passage: "Điều hướng tới đoạn trích trên trang",
  search_user_notes: "Tìm ghi chú",
  read_user_note: "Đọc ghi chú",
  search_library_documents: "Tìm kiếm thư viện",
  read_document_excerpt: "Đọc đoạn trích tài liệu",
  list_courses: "Liệt kê khóa học",
  inspect_note_vault: "Xem thư mục và liên kết",
  search_highlights: "Tìm đoạn tô sáng",
  read_note_canvas: "Đọc Canvas",
  read_daily_note: "Đọc nhật ký theo ngày",
  propose_update_note: "Soạn bản sửa ghi chú",
  propose_delete_note: "Soạn đề xuất xóa ghi chú",
  propose_daily_note: "Soạn nhật ký học tập",
  propose_create_folder: "Đề xuất thư mục",
  propose_update_folder: "Đề xuất sửa thư mục",
  propose_delete_folder: "Đề xuất xóa thư mục",
  propose_create_canvas: "Soạn Canvas",
  propose_update_canvas: "Soạn bản sửa Canvas",
  propose_delete_canvas: "Soạn đề xuất xóa Canvas",
  propose_create_note: "Soạn đề xuất ghi chú",
  propose_create_flashcards: "Soạn đề xuất thẻ ghi nhớ",
  propose_create_bookmark: "Soạn đề xuất đánh dấu trang",
  propose_create_highlight_note: "Soạn đề xuất highlight",
  search_flashcards: "Tìm kiếm thẻ Flashcard",
  get_flashcard_stats: "Kiểm tra thống kê FSRS",
  propose_update_flashcard: "Soạn đề xuất sửa Flashcard",
  propose_delete_flashcard: "Soạn đề xuất xóa Flashcard",
  list_quizzes_and_attempts: "Đọc bài kiểm tra & lịch sử làm bài",
  propose_create_quiz: "Soạn đề xuất bài kiểm tra",
  read_document_summaries: "Đọc tóm tắt & Mindmap đã lưu",
  propose_create_summary: "Soạn đề xuất tóm tắt / Mindmap",
  get_study_progress_and_mastery: "Xem tiến độ học tập & điểm yếu",
  open_studio_tab: "Mở tab Studio",
  open_note_in_studio: "Mở ghi chú trong Studio",
  launch_remedial_quiz: "Khởi chạy Quiz củng cố",
  start_flashcard_review: "Bắt đầu ôn tập Flashcard",
  search_workspace_library: "Tra cứu chéo thư viện PageWise",
  inspect_document_details: "Kiểm tra chi tiết tài liệu",
  search_other_document_exact: "Tìm kiếm chính xác tài liệu khác",
  inspect_course_details: "Xem chi tiết khóa học",
  search_course_studio_items: "Tìm tài liệu trong Studio Học liệu",
  read_course_studio_item: "Đọc tài liệu trong Studio Học liệu",
  propose_update_highlight: "Soạn đề xuất sửa Highlight",
  propose_delete_highlight: "Soạn đề xuất xóa Highlight",
  propose_update_document_metadata: "Soạn đề xuất phân loại tài liệu",
  propose_update_learner_profile: "Soạn đề xuất cập nhật hồ sơ học tập",
  propose_create_course_studio_item: "Soạn đề xuất lưu vào Course Studio",
  list_course_sources_and_outlines: "Đọc danh sách nguồn & mục lục khóa học",
  search_course_semantic: "Tra cứu ngữ nghĩa đa tài liệu khóa học",
  search_course_exact: "Tìm kiếm chính xác trong tài liệu khóa học",
  read_course_source_units: "Đọc sâu các trang tài liệu nguồn",
  compare_sources_on_topic: "Đối chiếu chéo nhiều nguồn tài liệu",
  inspect_course_mastery_and_weakspots: "Kiểm tra tiến độ & lỗ hổng môn học",
  list_and_read_course_studio: "Đọc tài liệu trong Course Studio",
  open_course_source_passage: "Mở đoạn trích trong trình đọc nguồn",
  open_course_studio_panel: "Mở bảng công cụ Course Studio",
  propose_course_studio_artifact: "Soạn đề xuất tài liệu Course Studio",
  propose_course_flashcards: "Soạn đề xuất thẻ Flashcard khóa học",
  propose_update_course_study_plan: "Soạn đề xuất cập nhật kế hoạch học",
  fetch_web_url: "Truy cập & đọc trang web",
  list_workspace_files: "Liệt kê tệp trong Workspace",
  read_workspace_file: "Đọc tệp trong Workspace",
  search_workspace_files: "Tìm kiếm trong thư mục Workspace",
  inspect_spreadsheet: "Phân tích bảng tính",
  create_artifact_file: "Tạo tệp kết quả tải về",
  read_artifact: "Đọc Artifact",
  write_artifact: "Soạn và kiểm tra Artifact",
  run_workspace_js: "Chạy mã JS trên Workspace",
  run_workspace_python: "Chạy mã Python (Pyodide WASM)",
  remember_user_fact: "Lưu vào bộ nhớ dài hạn",
  search_user_memory: "Tra cứu bộ nhớ dài hạn",
  fetch_multiple_urls: "Đọc song song nhiều trang web",
  update_task_plan: "Cập nhật kế hoạch thực hiện",
  load_skill: "Nạp kỹ năng chuyên môn (Skill)",
  read_skill_reference: "Đọc tài liệu tham chiếu của Skill",
  read_tool_output: "Đọc thêm kết quả công cụ đã lưu tạm",
  delegate_subagent: "Giao việc cho Sub-agent nghiên cứu",
  delegate_subagents: "Chạy song song các Sub-agent nghiên cứu",
  google_search: "Tìm kiếm Google",
  web_search: "Tìm kiếm Web",
  url_context: "Đọc ngữ cảnh URL",
  web_fetch: "Đọc trang web",
  code_execution: "Chạy mã trong Sandbox",
  code_interpreter: "Chạy mã Python Sandbox",
};

const TOOL_LABELS_EN: Record<string, string> = {
  read_document_units: "Reading document pages",
  search_document_exact: "Exact search in document",
  search_document_semantic: "Semantic search across document",
  get_document_outline: "Reading document outline",
  read_user_annotations: "Reading your notes & highlights",
  navigate_viewer_to_passage: "Navigating to passage",
  search_user_notes: "Searching notes",
  read_user_note: "Reading a note",
  search_library_documents: "Searching library",
  read_document_excerpt: "Reading document excerpt",
  list_courses: "Listing courses",
  inspect_note_vault: "Inspecting folders and links",
  search_highlights: "Searching highlights",
  read_note_canvas: "Reading canvas",
  read_daily_note: "Reading daily journal",
  propose_update_note: "Drafting note edits",
  propose_delete_note: "Drafting note deletion",
  propose_daily_note: "Drafting a journal entry",
  propose_create_folder: "Proposing a folder",
  propose_update_folder: "Proposing folder changes",
  propose_delete_folder: "Proposing folder deletion",
  propose_create_canvas: "Drafting a canvas",
  propose_update_canvas: "Drafting canvas edits",
  propose_delete_canvas: "Proposing canvas deletion",
  propose_create_note: "Drafting note card",
  propose_create_flashcards: "Drafting flashcard set",
  search_flashcards: "Searching flashcards",
  get_flashcard_stats: "Checking FSRS flashcard stats",
  propose_update_flashcard: "Drafting flashcard update",
  propose_delete_flashcard: "Drafting flashcard deletion",
  list_quizzes_and_attempts: "Inspecting quizzes & attempts",
  propose_create_quiz: "Drafting quiz proposal",
  read_document_summaries: "Reading saved summaries & mindmaps",
  propose_create_summary: "Drafting summary / mindmap",
  get_study_progress_and_mastery: "Checking mastery & study logs",
  open_studio_tab: "Opening Studio tab",
  open_note_in_studio: "Opening note in Studio",
  launch_remedial_quiz: "Launching remedial quiz",
  start_flashcard_review: "Starting flashcard review",
  search_workspace_library: "Searching PageWise library",
  inspect_document_details: "Inspecting document details",
  search_other_document_exact: "Exact search in document",
  inspect_course_details: "Inspecting course details",
  search_course_studio_items: "Searching Course Studio items",
  read_course_studio_item: "Reading Course Studio item",
  list_course_sources_and_outlines: "Listing course sources & outlines",
  search_course_semantic: "Semantic search across course sources",
  search_course_exact: "Exact search across course sources",
  read_course_source_units: "Reading course source pages",
  compare_sources_on_topic: "Comparing multiple course sources",
  inspect_course_mastery_and_weakspots: "Checking course mastery & weak spots",
  list_and_read_course_studio: "Reading Course Studio items",
  open_course_source_passage: "Opening passage in Document Stage",
  open_course_studio_panel: "Opening Course Studio view",
  propose_course_studio_artifact: "Drafting Course Studio artifact",
  propose_course_flashcards: "Drafting course flashcards",
  propose_update_course_study_plan: "Drafting study plan update",
  propose_update_highlight: "Drafting highlight update",
  propose_delete_highlight: "Drafting highlight deletion",
  propose_update_document_metadata: "Drafting document organization",
  propose_update_learner_profile: "Drafting learner profile update",
  propose_create_course_studio_item: "Drafting Course Studio item",
  propose_create_bookmark: "Drafting bookmark",
  propose_create_highlight_note: "Drafting highlight",
  fetch_web_url: "Fetching web page",
  list_workspace_files: "Listing workspace files",
  read_workspace_file: "Reading workspace file",
  search_workspace_files: "Searching workspace files",
  inspect_spreadsheet: "Inspecting spreadsheet",
  create_artifact_file: "Generating downloadable file",
  read_artifact: "Reading artifact",
  write_artifact: "Writing and validating artifact",
  run_workspace_js: "Running Workspace JS sandbox",
  run_workspace_python: "Running Python sandbox (Pyodide WASM)",
  remember_user_fact: "Saving to long-term memory",
  search_user_memory: "Searching long-term memory",
  fetch_multiple_urls: "Fetching multiple web pages",
  update_task_plan: "Updating task plan",
  load_skill: "Loading specialist Skill",
  read_skill_reference: "Reading Skill reference",
  read_tool_output: "Reading offloaded tool output",
  delegate_subagent: "Running research sub-agent",
  delegate_subagents: "Running parallel research sub-agents",
  google_search: "Google Search",
  web_search: "Web Search",
  url_context: "Reading URL context",
  web_fetch: "Fetching web page",
  code_execution: "Running code sandbox",
  code_interpreter: "Running Python sandbox",
};

export function getToolLabel(toolName: string, locale: "vi" | "en"): string {
  const dict = locale === "vi" ? TOOL_LABELS_VI : TOOL_LABELS_EN;
  return dict[toolName] || toolName;
}

export function summarizeToolOutput(
  toolName: string,
  output: unknown,
  locale: "vi" | "en"
): string {
  if (!output || typeof output !== "object") {
    return typeof output === "string" ? output.slice(0, 140) : "";
  }
  const obj = output as Record<string, unknown>;
  if (typeof obj.summary === "string" && obj.summary.trim()) {
    return obj.summary.slice(0, 160);
  }
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.slice(0, 160);
  }
  if (toolName === "fetch_web_url" && typeof obj.title === "string") {
    return obj.title.slice(0, 140);
  }
  if (Array.isArray(obj.hits)) {
    return locale === "vi"
      ? `Tìm thấy ${obj.hits.length} kết quả`
      : `Found ${obj.hits.length} matches`;
  }
  if (Array.isArray(obj.units)) {
    return locale === "vi"
      ? `Đã đọc ${obj.units.length} trang/mục`
      : `Read ${obj.units.length} unit(s)`;
  }
  return locale === "vi" ? "Hoàn tất" : "Completed";
}

export function tryExtractCodeExecution(
  toolName: string,
  input: unknown,
  output: unknown,
  id: string
): ChatCodeExecutionPart | null {
  const isCodeTool =
    toolName === "code_execution" ||
    toolName === "code_interpreter" ||
    toolName === "run_workspace_js";
  if (!isCodeTool) return null;

  const inObj = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;
  const outObj = (output && typeof output === "object" ? output : {}) as Record<
    string,
    unknown
  >;

  const code =
    (typeof inObj.code === "string" && inObj.code) ||
    (typeof inObj.command === "string" && inObj.command) ||
    (typeof outObj.code === "string" && outObj.code) ||
    "";
  const stdout =
    (typeof outObj.stdout === "string" && outObj.stdout) ||
    (typeof outObj.output === "string" && outObj.output) ||
    (Array.isArray(outObj.outputs)
      ? outObj.outputs
          .map((item) => {
            if (typeof item === "string") return item;
            if (item && typeof item === "object" && "logs" in item) {
              return String((item as { logs?: unknown }).logs ?? "");
            }
            return JSON.stringify(item);
          })
          .filter(Boolean)
          .join("\n")
      : "");
  const stderr =
    (typeof outObj.stderr === "string" && outObj.stderr) ||
    (typeof outObj.error === "string" && outObj.error) ||
    "";

  if (!code && !stdout && !stderr) return null;

  return {
    type: "code-execution",
    id,
    language:
      typeof inObj.language === "string" && inObj.language
        ? inObj.language.toLowerCase()
        : typeof outObj.language === "string" && outObj.language
          ? outObj.language.toLowerCase()
          : toolName === "run_workspace_js"
            ? "javascript"
            : "python",
    code,
    stdout: stdout || undefined,
    stderr: stderr || undefined,
    outcome: stderr ? "error" : "ok",
  };
}

export function formatToolOutputPreview(output: unknown): string | undefined {
  if (!output) return undefined;
  if (typeof output === "string") {
    const trimmed = output.trim();
    return trimmed ? trimmed.slice(0, 420) : undefined;
  }
  if (typeof output !== "object") return undefined;
  const obj = output as Record<string, unknown>;
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.trim().slice(0, 420);
  }
  if (Array.isArray(obj.hits) && obj.hits.length > 0) {
    const lines = obj.hits.slice(0, 4).map((h) => {
      if (!h || typeof h !== "object") return String(h);
      const rec = h as Record<string, unknown>;
      const title =
        typeof rec.title === "string"
          ? rec.title
          : typeof rec.unitLabel === "string"
            ? rec.unitLabel
            : "";
      const snip =
        typeof rec.snippet === "string"
          ? rec.snippet
          : typeof rec.content === "string"
            ? rec.content
            : "";
      return [title, snip.slice(0, 110)].filter(Boolean).join(" — ");
    });
    return lines.join("\n").slice(0, 420);
  }
  if (Array.isArray(obj.units) && obj.units.length > 0) {
    const lines = obj.units.slice(0, 3).map((u) => {
      if (!u || typeof u !== "object") return String(u);
      const rec = u as Record<string, unknown>;
      const label =
        typeof rec.unitLabel === "string" ? rec.unitLabel : `Unit ${rec.unitIndex ?? ""}`;
      const text = typeof rec.text === "string" ? rec.text.slice(0, 120) : "";
      return `${label}: ${text}`;
    });
    return lines.join("\n").slice(0, 420);
  }
  if (typeof obj.content === "string" && obj.content.trim()) {
    return obj.content.trim().slice(0, 360);
  }
  return undefined;
}

export function buildFinalParts(state: {
  timelineParts: ChatMessagePart[];
  reasoningText: string;
  reasoningDurationMs?: number;
  toolParts: ChatToolInvocationPart[];
  codeParts: ChatCodeExecutionPart[];
  sources: ChatWebSource[];
  searchQueries: string[];
  actionCards: ChatActionCardPart[];
}): ChatMessagePart[] {
  if (state.timelineParts.length > 0) {
    const out: ChatMessagePart[] = state.timelineParts.map((part) => {
      if (
        part.type === "reasoning" &&
        part.durationMs === undefined &&
        state.reasoningDurationMs !== undefined
      ) {
        return { ...part, durationMs: state.reasoningDurationMs };
      }
      return part;
    });
    const existingToolIds = new Set(
      out.filter((p) => p.type === "tool-invocation").map((p) => p.id)
    );
    for (const t of state.toolParts) {
      if (!existingToolIds.has(t.id)) out.push(t);
    }
    const existingCodeIds = new Set(
      out.filter((p) => p.type === "code-execution").map((p) => p.id)
    );
    for (const c of state.codeParts) {
      if (!existingCodeIds.has(c.id)) out.push(c);
    }
    if (state.sources.length > 0 || state.searchQueries.length > 0) {
      out.push({
        type: "sources",
        sources: state.sources,
        searchQueries:
          state.searchQueries.length > 0 ? state.searchQueries : undefined,
      });
    }
    const existingCardIds = new Set(
      out.filter((p) => p.type === "action-card").map((p) => p.id)
    );
    for (const a of state.actionCards) {
      if (!existingCardIds.has(a.id)) out.push(a);
    }
    return out;
  }

  const parts: ChatMessagePart[] = [];
  if (state.reasoningText.trim()) {
    parts.push({
      type: "reasoning",
      text: state.reasoningText.trim(),
      durationMs: state.reasoningDurationMs,
    });
  }
  for (const t of state.toolParts) parts.push(t);
  for (const c of state.codeParts) parts.push(c);
  if (state.sources.length > 0 || state.searchQueries.length > 0) {
    parts.push({
      type: "sources",
      sources: state.sources,
      searchQueries:
        state.searchQueries.length > 0 ? state.searchQueries : undefined,
    });
  }
  for (const a of state.actionCards) parts.push(a);
  return parts;
}
