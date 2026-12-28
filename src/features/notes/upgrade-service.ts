import { generateText } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { updateNote } from "./service";

export const deepenCompiledHighlightNoteSchema = z.object({
  action: z.literal("deepen_compiled_note").optional(),
  noteId: z.string().min(1),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type DeepenCompiledHighlightNoteInput = z.infer<
  typeof deepenCompiledHighlightNoteSchema
>;

/**
 * Two-way AI Flywheel (Strong AI -> Compiled Highlight Note):
 * Elevates a locally compiled highlight note into a critical synthesis that flags
 * knowledge gaps, connects concepts across sections, and appends self-check questions.
 */
export async function deepenCompiledHighlightNoteWithAi(
  input: DeepenCompiledHighlightNoteInput,
  abortSignal?: AbortSignal
) {
  const db = getDb();
  const noteRow = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, input.noteId))
    .get();
  if (!noteRow) {
    throw new ApiError(404, "Note not found");
  }

  const aiTask = resolveAiTaskRuntime("noteAi", {
    documentId: noteRow.documentId ?? undefined,
    locale: input.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Chưa cấu hình AI Provider để đào sâu ghi chú."
        : "No AI provider configured to deepen this note."
    );
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const prompt =
    input.locale === "vi"
      ? `Dưới đây là bản Ghi chú do người học tự biên soạn cục bộ từ các Highlight trong tài liệu.
Hãy NÂNG CẤP thành bài tổng hợp phản biện sâu bằng tiếng Việt:
1. Giữ nguyên các trích dẫn cốt lõi và vị trí trang/mục gốc.
2. Kết nối các ý rời rạc thành mạch logic nhân quả / cấu trúc hệ thống.
3. Giải đáp trực tiếp các mục "Chưa hiểu / Cần hỏi" (nếu có) và chỉ ra những lỗ hổng kiến thức cần bổ sung.
4. Thêm mục "## Câu hỏi tự kiểm tra" gồm 3 câu hỏi vận dụng cuối bài.
Trả về nội dung Markdown sạch.

TIÊU ĐỀ: ${noteRow.title}
NỘI DUNG GỐC:
${noteRow.content.slice(0, 14000)}`
      : `Below is a study note compiled locally from the learner's highlights.
ELEVATE it into a critical synthesis in English:
1. Preserve key source quotes and unit/page markers.
2. Weave isolated highlights into a cohesive causal or conceptual synthesis.
3. Address any "Confusion / Question" items and point out blind spots or missing links.
4. Append a "## Self-Check Questions" section with 3 applied questions.
Return clean Markdown only.

TITLE: ${noteRow.title}
ORIGINAL NOTE:
${noteRow.content.slice(0, 14000)}`;

  const res = await generateText({
    maxRetries: 0,
    model,
    temperature: 0.35,
    maxOutputTokens: 2400,
    abortSignal,
    prompt,
  });

  const deepenedMarkdown = res.text.trim();
  if (!deepenedMarkdown) {
    throw new ApiError(502, "AI returned empty response");
  }

  const existingTags = safeJsonParse<string[]>(noteRow.tagsJson, []);
  const nextTags = existingTags.includes("ai-upgraded")
    ? existingTags
    : [...existingTags, "ai-upgraded"];
  const existingProps = safeJsonParse<Record<string, string>>(
    noteRow.propertiesJson,
    {}
  );

  const updated = updateNote(noteRow.id, {
    content: deepenedMarkdown,
    tags: nextTags,
    properties: {
      ...existingProps,
      source_mode: "ai_upgraded",
    },
  });

  return { note: updated, markdown: deepenedMarkdown };
}
