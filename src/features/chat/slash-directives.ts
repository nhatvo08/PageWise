import { slashCommandRegistry } from "@/core";
import { BUILTIN_SKILL_PRESETS } from "./skills-presets";
import { SLASH_COMMANDS } from "./slash-commands";
import { extractLeadingSkillTokens, hasGrillMeToken } from "./skill-tokens";
import type { ChatRuntimeOptions } from "./types";

const BUILTIN_SKILL_PRESET_BY_SLUG = new Map(
  BUILTIN_SKILL_PRESETS.map((preset) => [preset.slug.toLowerCase(), preset])
);

export type SlashDirectiveRuntimePatch = Partial<ChatRuntimeOptions> & {
  workspaceTools?: boolean;
};

export interface SlashDirectiveResolution {
  block: string;
  commands: string[];
  slugs: string[];
  hasGrillMe: boolean;
  requiresTools: boolean;
  runtimePatch: SlashDirectiveRuntimePatch;
}

const STANDALONE_EXTRA_DIRECTIVES: Record<
  string,
  {
    runtimePatch?: SlashDirectiveRuntimePatch;
    build: (arg: string, locale: "vi" | "en") => string;
  }
> = {
  code: {
    build: (arg, locale) =>
      locale === "vi"
        ? `Viết giải pháp code sạch, đầy đủ kiểu dữ liệu và nêu ngắn gọn edge cases cho: ${arg || "yêu cầu hiện tại"}.`
        : `Write clean, type-safe code with brief edge-case notes for: ${arg || "the current request"}.`,
  },
  library: {
    runtimePatch: { workspaceTools: true },
    build: (arg, locale) =>
      locale === "vi"
        ? `Dùng công cụ tra cứu thư viện tài liệu và ghi chú PageWise của người dùng để tìm và tổng hợp thông tin về: ${arg || "chủ đề hiện tại"}.`
        : `Use PageWise library and notes tools to search and synthesize information on: ${arg || "the current topic"}.`,
  },
  compact: {
    build: (arg, locale) =>
      locale === "vi"
        ? `Nén cuộc trò chuyện thành checkpoint ngắn gọn: (1) Mục tiêu chính, (2) Quyết định/dữ kiện đã chốt, (3) Tệp/tài nguyên liên quan, (4) Việc cần làm tiếp theo.${arg ? ` Lưu ý thêm: ${arg}` : ""}`
        : `Compact this conversation into a concise checkpoint: (1) Core goal, (2) Confirmed decisions/facts, (3) Relevant files/resources, (4) Next steps.${arg ? ` Extra focus: ${arg}` : ""}`,
  },
  memory: {
    runtimePatch: { workspaceTools: true },
    build: (arg, locale) =>
      arg.trim()
        ? locale === "vi"
          ? `Gọi remember_user_fact để lưu thông tin sau vào bộ nhớ dài hạn: ${arg}`
          : `Call remember_user_fact to save this to long-term memory: ${arg}`
        : locale === "vi"
          ? "Gọi search_user_memory để liệt kê những gì đang lưu trong bộ nhớ dài hạn của người dùng."
          : "Call search_user_memory to list what is currently saved in long-term memory.",
  },
};

function buildGrillMeDirective(locale: "vi" | "en", body: string): string {
  if (locale === "vi") {
    return `[ACTIVE SKILL PROTOCOL: /grill-me]
Người dùng đã kích hoạt \`/grill-me\` cho yêu cầu: "${body || "(xem ngữ cảnh hội thoại)"}".
QUY TẮC BẮT BUỘC:
1. Khám phá trước bằng công cụ đọc (tài liệu, tệp Workspace, nguồn khóa học, ghi chú) nếu câu hỏi có thể tự trả lời từ ngữ cảnh sẵn có.
2. BẮT BUỘC dùng công cụ \`ask_user_question\` để phỏng vấn người dùng TỪNG CÂU MỘT theo cây quyết định (KHÔNG liệt kê câu hỏi bằng chữ thường).
3. Mỗi câu hỏi trong \`ask_user_question\` có 2–4 lựa chọn rõ ràng, đặt phương án bạn khuyên dùng ở vị trí đầu tiên với \`recommendedIndex: 0\` và \`allowOther: true\`.
4. Sau mỗi câu trả lời của người dùng, tiếp tục gọi \`ask_user_question\` cho nhánh quyết định chưa chốt kế tiếp cho đến khi đạt sự thống nhất hoàn toàn (hoặc người dùng bấm "Tiến hành luôn").
5. Khi đã chốt đủ thông tin, tóm tắt ngắn gọn các quyết định đã thống nhất rồi thực thi ngay yêu cầu của người dùng (kết hợp mọi skill/lệnh đi kèm khác nếu có).`;
  }
  return `[ACTIVE SKILL PROTOCOL: /grill-me]
The user invoked \`/grill-me\` for: "${body || "(see conversation context)"}".
MANDATORY PROTOCOL:
1. Explore available context first (documents, workspace files, course sources, notes) via read tools whenever a question can be answered without asking.
2. ALWAYS call \`ask_user_question\` to interview the user ONE focused question at a time walking down the decision tree (NEVER dump plain-text question lists).
3. Provide 2–4 crisp options per question, put your recommended option first with \`recommendedIndex: 0\`, and keep \`allowOther: true\`.
4. After each answer, call \`ask_user_question\` for the next unresolved decision branch until full shared understanding is reached (or the user signals to proceed now).
5. Once resolved, present a concise bullet summary of agreed decisions and immediately execute/deliver the user's request (combining any other attached skills/commands).`;
}

/**
 * Resolves leading `/command` and `/skill` tokens from a clean user message into
 * invisible system-prompt directives and runtime tool patches across all 3 chat surfaces.
 */
export function buildSlashCommandDirectivesBlock(args: {
  userRequest: string;
  locale: "vi" | "en";
  surface: "standalone" | "reader" | "course";
  currentUnit?: number;
  activeSkillSlugs?: readonly string[];
}): SlashDirectiveResolution {
  const parsed = extractLeadingSkillTokens(args.userRequest);
  const grillMe = hasGrillMeToken(args.userRequest);
  const activeSkillSet = new Set(
    (args.activeSkillSlugs ?? []).map((s) => s.trim().toLowerCase())
  );

  const blocks: string[] = [];
  const runtimePatch: SlashDirectiveRuntimePatch = {};
  let requiresTools = false;

  if (grillMe) {
    requiresTools = true;
    runtimePatch.workspaceTools = true;
    runtimePatch.agenticTools = true;
    blocks.push(buildGrillMeDirective(args.locale, parsed.body));
  }

  for (let i = 0; i < parsed.commands.length; i++) {
    const command = parsed.commands[i];
    const slug = parsed.slugs[i];
    if (slug === "grill-me") continue;
    // Apply built-in skill toolPresets even before buildChatPluginRuntime resolves activeSkillSlugs
    const builtInSkill = BUILTIN_SKILL_PRESET_BY_SLUG.get(slug);
    if (builtInSkill) {
      const presets = builtInSkill.toolPresets;
      if (presets.workspaceTools) {
        requiresTools = true;
        runtimePatch.workspaceTools = true;
        runtimePatch.agenticTools = true;
      }
      if (presets.codeExecution) runtimePatch.codeExecution = true;
      if (presets.webSearch) runtimePatch.webSearch = true;
      if (presets.urlContext) runtimePatch.urlContext = true;
    }
    // If a Skill with this slug is already injected in [ACTIVE SKILL: ...], just ensure tools are enabled
    if (activeSkillSet.has(slug)) {
      requiresTools = true;
      runtimePatch.workspaceTools = true;
      runtimePatch.agenticTools = true;
      continue;
    }

    if (args.surface === "course") {
      const courseCmd = slashCommandRegistry
        .list()
        .find((c) => c.surfaces?.includes("course") && c.command.toLowerCase() === command);
      if (courseCmd) {
        if (courseCmd.runtimePatch) {
          Object.assign(runtimePatch, courseCmd.runtimePatch);
        }
        const directive = courseCmd.buildPrompt(parsed.body, args.locale, args.currentUnit ?? 1);
        blocks.push(`[ACTIVE COMMAND: ${command}]\n${directive}`);
        requiresTools = true;
        runtimePatch.agenticTools = true;
        runtimePatch.workspaceTools = true;
        continue;
      }
    }

    const standaloneExtra = STANDALONE_EXTRA_DIRECTIVES[slug];
    if (args.surface === "standalone" && standaloneExtra) {
      if (standaloneExtra.runtimePatch) {
        Object.assign(runtimePatch, standaloneExtra.runtimePatch);
        if (standaloneExtra.runtimePatch.workspaceTools) requiresTools = true;
      }
      blocks.push(`[ACTIVE COMMAND: ${command}]\n${standaloneExtra.build(parsed.body, args.locale)}`);
      continue;
    }

    const readerCmd = SLASH_COMMANDS.find((c) => c.command.toLowerCase() === command);
    if (readerCmd) {
      if (readerCmd.runtimePatch) {
        Object.assign(runtimePatch, readerCmd.runtimePatch);
        if (readerCmd.runtimePatch.agenticTools) {
          runtimePatch.workspaceTools = true;
          requiresTools = true;
        }
      }
      const directive = readerCmd.buildPrompt(parsed.body, args.locale, args.currentUnit ?? 1);
      blocks.push(`[ACTIVE COMMAND: ${command}]\n${directive}`);
    }
  }

  // If any non-grill-me skills are active, gently remind AI it may use ask_user_question for real ambiguities
  if (!grillMe && activeSkillSet.size > 0) {
    requiresTools = true;
    runtimePatch.workspaceTools = true;
    runtimePatch.agenticTools = true;
    blocks.push(
      args.locale === "vi"
        ? "[HƯỚNG DẪN SKILL]: Tuân thủ sát quy trình của Skill đang kích hoạt ở trên. Nếu yêu cầu còn điểm mơ hồ quan trọng ảnh hưởng lớn đến kết quả, hãy dùng công cụ `ask_user_question` (kèm phương án đề xuất `recommendedIndex: 0`) thay vì hỏi bằng chữ thường."
        : "[SKILL GUIDANCE]: Follow the active Skill workflow closely. If any high-impact requirement is genuinely ambiguous, call `ask_user_question` (with `recommendedIndex: 0`) instead of asking plain-text questions."
    );
  }

  return {
    block: blocks.join("\n\n"),
    commands: parsed.commands,
    slugs: parsed.slugs,
    hasGrillMe: grillMe,
    requiresTools,
    runtimePatch,
  };
}
