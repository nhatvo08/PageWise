import { generateText } from "ai";
import { z } from "zod";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { getAiFailure, InvalidAiOutputError } from "@/lib/ai/provider-error";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import { truncateByBudget } from "@/lib/ai/retrieval";
import { ApiError } from "@/shared/api/route-handler";
import { getNoteAttachmentById } from "./attachment-service";

export const attachmentAiActionSchema = z.object({
  action: z.enum(["summarize", "key_points", "study_table", "checklist"]),
  locale: z.enum(["vi", "en"]).default("vi"),
});

export type AttachmentAiAction = z.infer<typeof attachmentAiActionSchema>["action"];

function buildAttachmentAiPrompt(params: {
  action: AttachmentAiAction;
  locale: "vi" | "en";
  fileName: string;
  fileKind: string;
  extractedText: string;
}): string {
  const isVi = params.locale === "vi";
  const body = truncateByBudget(params.extractedText.trim(), 18_000);

  const instructionByAction: Record<AttachmentAiAction, string> = {
    summarize: isVi
      ? "Hãy tóm tắt tài liệu đính kèm này bằng Markdown rõ ràng, mạch lạc (gồm Tổng quan ngắn gọn, Các luận điểm chính dạng bullet, và Kết luận/Ghi nhớ). Chỉ dựa trên nội dung tài liệu."
      : "Summarize this attached document in clear, well-structured Markdown (brief Overview, main points as bullets, and Key Takeaway). Ground strictly in the document content.",
    key_points: isVi
      ? "Hãy trích xuất các ý chính, định nghĩa, công thức hoặc con số quan trọng nhất từ tài liệu này dưới dạng danh sách ngắn gọn dễ ôn tập trong ghi chú Markdown."
      : "Extract the most important key points, definitions, formulas, or figures from this document as concise study bullets in Markdown.",
    study_table: isVi
      ? "Hãy chuyển đổi thông tin cốt lõi của tài liệu thành một bảng Markdown trực quan (so sánh / hệ thống hóa khái niệm, thuộc tính, ý nghĩa) để chèn ngay vào ghi chú."
      : "Distill the core information of this document into a clean Markdown table (structuring concepts, attributes, and takeaways) ready to insert into a note.",
    checklist: isVi
      ? "Hãy tạo một danh sách hành động / checklist ôn tập (`- [ ] ...`) cụ thể dựa trên nội dung tài liệu này để người học tự kiểm tra hoặc triển khai."
      : "Create a concrete study or action checklist (`- [ ] ...`) grounded in this document so the reader can review or act on it.",
  };

  return `${instructionByAction[params.action]}

Document: ${params.fileName} (${params.fileKind})

--- CONTENT ---
${body}
--- END CONTENT ---`;
}

export async function runAttachmentAiAction(
  attachmentId: string,
  input: z.infer<typeof attachmentAiActionSchema>,
  signal?: AbortSignal
): Promise<{ action: AttachmentAiAction; markdown: string }> {
  const attachment = getNoteAttachmentById(attachmentId, {
    includeExtractedText: true,
  });

  const sourceText =
    attachment.extractedText?.trim() ||
    attachment.metadata.previewText?.trim() ||
    attachment.metadata.previewExcerpt?.trim() ||
    "";

  if (!sourceText) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Tệp này không có văn bản trích xuất được để AI phân tích. Bạn có thể đưa tệp vào Thư viện để chạy OCR/phân tích đa phương tiện."
        : "This attachment has no extractable text for AI analysis. You can import it to Library for OCR or multimodal processing."
    );
  }

  const { config, override } = resolveAiTaskRuntime("noteAi", {
    locale: input.locale,
    documentId: attachment.linkedDocumentId || undefined,
  });

  if (!config) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const model = createLanguageModelFromConfig(config);
  const prompt = buildAttachmentAiPrompt({
    action: input.action,
    locale: input.locale,
    fileName: attachment.fileName,
    fileKind: attachment.fileKind,
    extractedText: sourceText,
  });

  try {
    const result = await generateText({
      model,
      prompt,
      abortSignal: signal ?? new AbortController().signal,
      maxRetries: 0,
      system: applyModelSystemPrefix(undefined, config),
      ...buildGenerationCallParams(config, {
        temperature: override?.temperature ?? 0.3,
      }),
      maxOutputTokens: getEffectiveMaxTokens(config, 1800),
    });

    const markdown = result.text.trim();
    if (!markdown) throw new InvalidAiOutputError("Empty attachment AI response");
    return { action: input.action, markdown };
  } catch (error) {
    const failure = getAiFailure(error, input.locale);
    if (failure) throw new ApiError(failure.status, failure.message);
    throw error;
  }
}
