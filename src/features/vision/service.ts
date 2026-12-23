import { resolveAiTaskRuntime } from "@/features/settings/server";
import { generateText } from "ai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { getChunksForUnit, truncateByBudget } from "@/lib/ai/retrieval";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import {
  extractJsonPayload,
  stripReasoningAndOuterFence,
} from "@/lib/ai/structured";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { combineAbortSignals } from "@/lib/ai/abort";
import { ApiError } from "@/shared/api/route-handler";
import { visionFlashcardSchema, type VisionRequestInput } from "./schemas";
import { buildVisionPrompt } from "./prompts";

export async function runVisionAnalysis(
  parsed: VisionRequestInput,
  abortSignal?: AbortSignal
): Promise<{
  action: VisionRequestInput["action"];
  markdown: string;
  flashcard?: { front: string; back: string } | null;
  providerName: string;
  model: string;
}> {
  const image = parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale);

  const aiTask = resolveAiTaskRuntime("visionQa", { documentId: parsed.documentId, locale: parsed.locale, explicitProviderId: parsed.providerId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  if (
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ phân tích hình ảnh (Vision). Vui lòng chọn model hỗ trợ Vision như Gemini 2.5 Flash/Pro, GPT-4o hoặc Claude 3.5/4 trong Cài đặt.`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support Vision. Please select a Vision-capable model (e.g. Gemini 2.5 Flash/Pro, GPT-4o, or Claude 3.5/4) in Settings.`
    );
  }

  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const unitChunks = getChunksForUnit(doc.id, parsed.unitIndex).slice(0, 4);
  const unitContext = truncateByBudget(
    unitChunks
      .map(
        (c) =>
          `[${c.unitLabel}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n"),
    4500
  );

  const unitDisplay =
    parsed.unitLabel.trim() ||
    (parsed.locale === "vi"
      ? `Mục ${parsed.unitIndex}`
      : `Unit ${parsed.unitIndex}`);
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const prompt = buildVisionPrompt({
    action: parsed.action,
    locale: parsed.locale,
    docTitle: doc.title,
    unitDisplay,
    unitContext,
    customPrompt: parsed.customPrompt,
    profilePrompt,
  });

  const model = createLanguageModelFromConfig(providerCfg);
  const visionCallParams = buildGenerationCallParams(providerCfg, {
    temperature: parsed.action === "extract_table_latex" ? 0.1 : 0.3,
  });
  const res = await generateText({
    maxRetries: 0,
    model,
    system: applyModelSystemPrefix(undefined, providerCfg),
    abortSignal: combineAbortSignals(
      abortSignal,
      getEffectiveTimeoutMs(providerCfg, 45_000)
    ),
    ...visionCallParams,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2048),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image", image: image.buffer, mediaType: image.mediaType },
        ],
      },
    ],
  });

  const cleanedText = stripReasoningAndOuterFence(res.text).trim();

  if (parsed.action === "create_flashcard") {
    let flashcard: { front: string; back: string } | null = null;
    try {
      const jsonStr = extractJsonPayload(res.text, "object");
      if (jsonStr) {
        const parsedJson = JSON.parse(jsonStr);
        const valid = visionFlashcardSchema.safeParse(parsedJson);
        if (valid.success) {
          flashcard = {
            front: valid.data.front.trim(),
            back: valid.data.back.trim(),
          };
        }
      }
    } catch {
      // Fallback: display raw markdown if model returned prose instead of JSON
    }

    return {
      action: parsed.action,
      markdown: flashcard
        ? `**${parsed.locale === "vi" ? "Mặt trước" : "Front"}:** ${flashcard.front}\n\n**${parsed.locale === "vi" ? "Mặt sau" : "Back"}:** ${flashcard.back}`
        : cleanedText,
      flashcard,
      providerName: providerCfg.name,
      model: providerCfg.model,
    };
  }

  return {
    action: parsed.action,
    markdown: cleanedText,
    flashcard: null,
    providerName: providerCfg.name,
    model: providerCfg.model,
  };
}
