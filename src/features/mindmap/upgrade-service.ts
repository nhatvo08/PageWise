import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import {
  generateStructuredJson,
  sanitizeMermaidDiagram,
} from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { summaryOutSchema, type UpgradeSummaryInput } from "./schemas";

/**
 * Two-way AI Flywheel (Strong AI -> Deterministic Mindmap / Outline):
 * Uses the user's local TOC+Highlight mindmap/outline as the verified structural skeleton
 * and asks strong AI to enrich causal connections, contrastive examples, and common pitfalls.
 */
export async function deepenDeterministicSummaryWithAi(
  input: UpgradeSummaryInput
) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.summaries)
    .where(eq(schema.summaries.id, input.summaryId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Summary not found");
  }

  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, existing.documentId))
    .get();

  const aiTask = resolveAiTaskRuntime("mindmap", {
    documentId: existing.documentId,
    locale: input.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Chưa cấu hình AI Provider để đào sâu Mindmap/Study Guide."
        : "No AI provider configured to deepen this Mindmap/Study Guide."
    );
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = aiTask.repairConfig
    ? createLanguageModelFromConfig(aiTask.repairConfig)
    : model;

  const instruction =
    input.locale === "vi"
      ? `Dưới đây là khung xương Mindmap Mermaid và bản tóm tắt cục bộ do người học tự dựng từ mục lục, khái niệm và các đoạn đánh dấu.
Hãy dùng cấu trúc này làm khung gốc và NÂNG CẤP SÂU:
1. Mở rộng Mindmap Mermaid hợp lệ (bắt đầu bằng "mindmap") bằng cách thêm các nhánh quan hệ nhân quả, điều kiện áp dụng và điểm dễ nhầm lẫn.
2. Làm giàu summaryMarkdown: giữ toàn bộ mục cốt lõi, thêm ví dụ đối chiếu, giải đáp các điểm chưa hiểu (nếu có) và 3 câu hỏi tự kiểm tra cuối bài.
Trả về JSON { summaryMarkdown, mermaidCode }.`
      : `Below is a local Mermaid mindmap and outline skeleton built by the learner from the document outline, concepts, and highlights.
Use this skeleton as your anchor and DEEPEN it:
1. Expand the valid Mermaid mindmap (starting with "mindmap") with causal relationships, boundary conditions, and common pitfalls.
2. Enrich summaryMarkdown: keep all core headings, add contrastive examples, clarify any open confusions, and append 3 self-check questions.
Return valid JSON { summaryMarkdown, mermaidCode }.`;

  const prompt = `${instruction}

DOCUMENT: ${doc?.title || existing.scopeLabel}
CURRENT MERMAID SKELETON:
\`\`\`mermaid
${existing.mermaidCode}
\`\`\`

CURRENT MARKDOWN SKELETON:
${existing.summaryMarkdown.slice(0, 10000)}`;

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: providerCfg,
    prompt,
    schema: summaryOutSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: 3200,
  });

  const mermaidCode = sanitizeMermaidDiagram(
    data.mermaidCode,
    doc?.title || existing.scopeLabel
  );
  const now = Date.now();
  const nextScopeLabel = existing.scopeLabel.includes("AI")
    ? existing.scopeLabel
    : `${existing.scopeLabel} · ${input.locale === "vi" ? "AI Đào sâu" : "AI Deepened"}`;

  db.update(schema.summaries)
    .set({
      scopeLabel: nextScopeLabel,
      sourceType: "ai_upgraded",
      summaryMarkdown: data.summaryMarkdown,
      mermaidCode,
      updatedAt: now,
    })
    .where(eq(schema.summaries.id, existing.id))
    .run();

  return {
    ...existing,
    scopeLabel: nextScopeLabel,
    sourceType: "ai_upgraded",
    summaryMarkdown: data.summaryMarkdown,
    mermaidCode,
    updatedAt: now,
  };
}
