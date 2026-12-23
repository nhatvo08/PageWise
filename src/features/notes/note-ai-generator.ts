import { generateText, type LanguageModel } from "ai";
import type { z } from "zod";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { getAiFailure, InvalidAiOutputError } from "@/lib/ai/provider-error";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson, repairMermaidWithAi } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import type { NoteAiInput } from "./schemas";

interface Attempt {
  config: ResolvedProviderConfig;
  model: LanguageModel;
  abortSignal: AbortSignal;
  maxRetries: number;
  repairModel: () => LanguageModel;
}

export function createNoteAiGenerator(parsed: NoteAiInput, signal?: AbortSignal) {
  const { config, override, repairConfig } = resolveAiTaskRuntime(
    parsed.action === "repair_mermaid" ? "structuredRepair" : "noteAi",
    {
      locale: parsed.locale,
      documentId: parsed.documentId || parsed.targetDocumentId || undefined,
    },
  );
  if (!config) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings.",
    );
  }
  const model = createLanguageModelFromConfig(config);
  const repairModel = () => (repairConfig ? createLanguageModelFromConfig(repairConfig) : model);
  const run = <T>(generate: (attempt: Attempt) => Promise<T>) =>
    generate({
      config,
      model,
      repairModel,
      maxRetries: 0,
      abortSignal: signal ?? new AbortController().signal,
    }).catch((error) => {
      const failure = getAiFailure(error, parsed.locale);
      if (failure) throw new ApiError(failure.status, failure.message);
      throw error;
    });

  return {
    text(prompt: string, tokens: number, temperature = 0.3) {
      return run(async ({ config, model, abortSignal, maxRetries }) => {
        const result = await generateText({
          model,
          prompt,
          abortSignal,
          maxRetries,
          system: applyModelSystemPrefix(undefined, config),
          ...buildGenerationCallParams(config, { temperature: override?.temperature ?? temperature }),
          maxOutputTokens: getEffectiveMaxTokens(config, tokens),
        });
        const text = result.text.trim();
        if (!text) throw new InvalidAiOutputError("Empty note response");
        return text;
      });
    },
    structured<T>(prompt: string, schema: z.ZodType<T>, tokens: number, expectedType: "array" | "object") {
      return run(({ config, model, repairModel, abortSignal, maxRetries }) =>
        generateStructuredJson({
          model,
          repairModel: repairModel(),
          providerConfig: config,
          maxRetries,
          prompt,
          schema,
          expectedType,
          abortSignal,
          temperature: override?.temperature ?? 0.3,
          maxOutputTokens: getEffectiveMaxTokens(config, tokens),
        }),
      );
    },
    repairMermaid(title: string) {
      return run(({ model, abortSignal, maxRetries }) =>
        repairMermaidWithAi(
          model,
          parsed.mermaidCode,
          parsed.errorMessage || "Syntax error",
          title,
          abortSignal,
          maxRetries,
        ),
      );
    },
  };
}

export type NoteAiGenerator = ReturnType<typeof createNoteAiGenerator>;
