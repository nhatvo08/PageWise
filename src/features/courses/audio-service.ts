import { resolveAiTaskRuntime } from "@/features/settings/server";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { getCourseAudioDir } from "@/db";
import {
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseGenerationContext } from "./course-context-builder";
import { buildCourseAudioScriptPrompt } from "./prompts";
import type {
  AudioDialogueTurn, AudioOverviewPayload, CourseStudioItem,
  GenerateCourseAudioInput,
} from "./schemas";
import { getCourseDetail } from "./service";
import { getCourseStudioItem, insertCourseStudioItem } from "./studio-service";
import { synthesizeHybridTts } from "./audio-synthesis";
export { synthesizeHybridTts } from "./audio-synthesis";

const generatedAudioScriptSchema = z.object({
  title: z.string().min(2).max(200),
  summary: z.string().min(5).max(800),
  hosts: z
    .object({
      a: z.string().min(1).max(40),
      b: z.string().min(1).max(40),
    })
    .optional(),
  turns: z
    .array(
      z.object({
        speaker: z.enum(["A", "B"]),
        style: z.string().max(120).optional().default("conversational"),
        text: z.string().min(2).max(1500),
        citationIndex: z.number().int().min(1).nullable().optional(),
      })
    )
    .min(2)
    .max(40),
});

export async function generateCourseAudioOverview(
  courseId: string,
  parsed: GenerateCourseAudioInput
): Promise<CourseStudioItem> {
  const aiTask = resolveAiTaskRuntime("studioAudio", { courseId, locale: parsed.locale, explicitProviderId: parsed.providerId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  const targetDocIds =
    parsed.documentIds && parsed.documentIds.length > 0
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Vui lòng chọn ít nhất một tài liệu trong môn học."
        : "Select at least one course source first."
    );
  }

  const ctx = await buildCourseGenerationContext({
    course,
    targetDocIds,
    providerCfg,
    focusQuery: parsed.focusPrompt,
    includeWeakSpots: true,
    maxBudgetChars: 24_000,
  });
  const citations = ctx.citations;

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  const callParams = providerCfg.model
    ? buildGenerationCallParams(providerCfg, { temperature: 0.5 })
    : {};

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: generatedAudioScriptSchema,
    expectedType: "object",
    temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.5,
    maxOutputTokens: getEffectiveMaxTokens(
      providerCfg,
      parsed.length === "deep" ? 5600 : parsed.length === "medium" ? 4200 : 3200
    ),
    prompt: buildCourseAudioScriptPrompt({
      courseTitle: course.title,
      length: parsed.length,
      focusPrompt: [parsed.focusPrompt, ctx.notebookBlock].filter(Boolean).join("\n"),
      docCatalog: ctx.docCatalog,
      numberedContext: ctx.numberedContext,
      weakSpotsSummary: ctx.weakSpotsSummary,
      locale: parsed.locale,
    }),
  });

  const hosts = {
    a: data.hosts?.a?.trim() || (parsed.locale === "vi" ? "Minh" : "Alex"),
    b: data.hosts?.b?.trim() || (parsed.locale === "vi" ? "Linh" : "Maya"),
  };
  const turns: AudioDialogueTurn[] = data.turns.map((t) => ({
    speaker: t.speaker,
    style: t.style || "conversational",
    text: t.text.trim(),
    citationIndex:
      t.citationIndex && t.citationIndex <= citations.length
        ? t.citationIndex
        : null,
  }));

  const tts = await synthesizeHybridTts({
    activeProvider: providerCfg,
    hosts,
    turns,
  });

  const payload: AudioOverviewPayload = {
    audioEngine: tts.audioEngine,
    hosts,
    summary: data.summary.trim(),
    turns,
    length: parsed.length,
    locale: parsed.locale,
    ttsFallbackReason: tts.ttsFallbackReason,
  };

  const transcriptMarkdown = [
    data.summary.trim(),
    "",
    ...turns.map((turn) => {
      const name = turn.speaker === "A" ? hosts.a : hosts.b;
      const cite = turn.citationIndex ? ` [${turn.citationIndex}]` : "";
      return `**${name}**: ${turn.text}${cite}`;
    }),
  ].join("\n\n");

  try {
    return insertCourseStudioItem({
      courseId,
      kind: "audio",
      title: data.title.trim() || `${course.title} Podcast`,
      contentMarkdown: transcriptMarkdown,
      payload: payload as unknown as Record<string, unknown>,
      sourceDocIds: targetDocIds,
      citations,
      audioFilePath: tts.audioFilePath,
      audioMimeType: tts.audioMimeType,
    });
  } catch (err) {
    if (tts.audioFilePath) {
      const safeName = path.basename(tts.audioFilePath);
      if (safeName === tts.audioFilePath && !safeName.includes("..")) {
        const fullPath = path.join(getCourseAudioDir(), safeName);
        try {
          if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
        } catch {
          // Ignore cleanup errors for missing/locked audio files
        }
      }
    }
    throw err;
  }
}

export function resolveCourseAudioFile(
  courseId: string,
  itemId: string
): { fullPath: string; fileName: string; mimeType: string; size: number } {
  const item = getCourseStudioItem(courseId, itemId);
  if (!item.audioFilePath) {
    throw new ApiError(404, "No synthesized audio file for this item");
  }
  const safeName = path.basename(item.audioFilePath);
  if (
    safeName !== item.audioFilePath ||
    safeName.includes("..") ||
    !/^[a-zA-Z0-9_-]+\.(wav|mp3|ogg)$/.test(safeName)
  ) {
    throw new ApiError(400, "Invalid audio file path");
  }
  const audioDir = path.resolve(getCourseAudioDir());
  const fullPath = path.resolve(audioDir, safeName);
  if (!fullPath.startsWith(audioDir + path.sep) || !fs.existsSync(fullPath)) {
    throw new ApiError(404, "Audio file not found on disk");
  }
  const stat = fs.statSync(fullPath);
  return {
    fullPath,
    fileName: safeName,
    mimeType: item.audioMimeType || "audio/wav",
    size: stat.size,
  };
}
