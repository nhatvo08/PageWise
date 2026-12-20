import fs from "fs";
import path from "path";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { getCourseAudioDir, getDb, schema } from "@/db";
import { decryptSecret } from "@/lib/crypto";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
  normalizeProviderBaseUrl,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseAudioScriptPrompt } from "./prompts";
import type {
  AudioDialogueTurn,
  AudioOverviewPayload,
  CourseStudioItem,
  CrossDocCitation,
  GenerateCourseAudioInput,
} from "./schemas";
import { getCourseDetail } from "./service";
import { getCourseStudioItem, insertCourseStudioItem } from "./studio-service";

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

interface TtsCandidate {
  providerType: "google" | "openai";
  apiKey: string;
  baseUrl: string;
}

function findTtsCandidate(
  activeProvider: ResolvedProviderConfig | null
): TtsCandidate | null {
  if (
    activeProvider &&
    (activeProvider.providerType === "google" ||
      activeProvider.providerType === "openai") &&
    activeProvider.apiKey
  ) {
    return {
      providerType: activeProvider.providerType,
      apiKey: activeProvider.apiKey,
      baseUrl: activeProvider.baseUrl,
    };
  }

  const db = getDb();
  const rows = db
    .select()
    .from(schema.aiProviders)
    .orderBy(desc(schema.aiProviders.isDefaultChat))
    .all();

  for (const preferred of ["google", "openai"] as const) {
    const match = rows.find(
      (r) => r.providerType === preferred && Boolean(r.apiKeyEncrypted)
    );
    if (!match) continue;
    try {
      const apiKey = decryptSecret(match.apiKeyEncrypted);
      if (apiKey) {
        return {
          providerType: preferred,
          apiKey,
          baseUrl: match.baseUrl || "",
        };
      }
    } catch {
      // Skip provider with corrupt key
    }
  }

  return null;
}

async function synthesizeGeminiMultiSpeakerTts(opts: {
  apiKey: string;
  hosts: { a: string; b: string };
  turns: AudioDialogueTurn[];
}): Promise<{ buffer: Buffer; ext: string; mimeType: string }> {
  const contentItems = opts.turns.map((turn) => ({
    type: "text",
    text: turn.text,
    annotations: [
      {
        type: "speech_metadata",
        speaker: turn.speaker === "A" ? opts.hosts.a : opts.hosts.b,
        style: turn.style || "natural and engaging",
      },
    ],
  }));

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      headers: {
        "x-goog-api-key": opts.apiKey,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: "gemini-3.8-flash-tts",
        input: [
          {
            type: "user_input",
            content: contentItems,
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: opts.hosts.a, voice: "Puck" },
              { speaker: opts.hosts.b, voice: "Kore" },
            ],
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Gemini TTS failed (${res.status}): ${errText.slice(0, 180)}`
    );
  }

  const data = (await res.json()) as {
    output_audio?: { data?: string; mime_type?: string };
  };
  const b64 = data.output_audio?.data;
  if (!b64) {
    throw new Error("Gemini TTS returned no audio payload");
  }

  const mimeType = data.output_audio?.mime_type || "audio/wav";
  const ext = mimeType.includes("mpeg") || mimeType.includes("mp3") ? "mp3" : "wav";
  return {
    buffer: Buffer.from(b64, "base64"),
    ext,
    mimeType,
  };
}

async function synthesizeOpenAiDialogueTts(opts: {
  apiKey: string;
  baseUrl: string;
  turns: AudioDialogueTurn[];
}): Promise<{ buffer: Buffer; ext: string; mimeType: string }> {
  const base =
    normalizeProviderBaseUrl(opts.baseUrl) || "https://api.openai.com/v1";
  const chunks: Buffer[] = [];

  for (const turn of opts.turns) {
    const res = await fetch(`${base}/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: "tts-1",
        voice: turn.speaker === "A" ? "alloy" : "nova",
        input: turn.text,
        response_format: "mp3",
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI TTS failed (${res.status})`);
    }
    const arr = await res.arrayBuffer();
    chunks.push(Buffer.from(arr));
  }

  return {
    buffer: Buffer.concat(chunks),
    ext: "mp3",
    mimeType: "audio/mpeg",
  };
}

export async function synthesizeHybridTts(opts: {
  activeProvider: ResolvedProviderConfig | null;
  hosts: { a: string; b: string };
  turns: AudioDialogueTurn[];
}): Promise<{
  audioEngine: AudioOverviewPayload["audioEngine"];
  audioFilePath: string | null;
  audioMimeType: string | null;
  ttsFallbackReason?: string;
}> {
  const candidate = findTtsCandidate(opts.activeProvider);
  if (!candidate) {
    return {
      audioEngine: "browser_tts",
      audioFilePath: null,
      audioMimeType: null,
      ttsFallbackReason: "No Gemini or OpenAI TTS provider configured",
    };
  }

  try {
    const synth =
      candidate.providerType === "google"
        ? await synthesizeGeminiMultiSpeakerTts({
            apiKey: candidate.apiKey,
            hosts: opts.hosts,
            turns: opts.turns,
          })
        : await synthesizeOpenAiDialogueTts({
            apiKey: candidate.apiKey,
            baseUrl: candidate.baseUrl,
            turns: opts.turns,
          });

    const fileName = `${createId("aud")}.${synth.ext}`;
    const fullPath = path.join(getCourseAudioDir(), fileName);
    fs.writeFileSync(fullPath, synth.buffer);

    return {
      audioEngine:
        candidate.providerType === "google" ? "gemini_tts" : "openai_tts",
      audioFilePath: fileName,
      audioMimeType: synth.mimeType,
    };
  } catch (err) {
    return {
      audioEngine: "browser_tts",
      audioFilePath: null,
      audioMimeType: null,
      ttsFallbackReason:
        err instanceof Error ? err.message : "Remote TTS unavailable",
    };
  }
}

export async function generateCourseAudioOverview(
  courseId: string,
  parsed: GenerateCourseAudioInput
): Promise<CourseStudioItem> {
  const providerCfg = getActiveChatProvider(parsed.providerId);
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

  const targetDocs = course.documents.filter((d) =>
    targetDocIds.includes(d.id)
  );
  const docTitleMap = new Map(targetDocs.map((d) => [d.id, d.title]));
  const citations: CrossDocCitation[] = [];
  const citationKeyMap = new Map<string, number>();
  const numberedParts: string[] = [];

  const registerExcerpt = (
    docId: string,
    unitIndex: number,
    unitLabel: string,
    heading: string,
    content: string
  ) => {
    const key = `${docId}:${unitIndex}`;
    let idx = citationKeyMap.get(key);
    if (!idx) {
      idx = citations.length + 1;
      citationKeyMap.set(key, idx);
      citations.push({
        index: idx,
        documentId: docId,
        documentTitle: docTitleMap.get(docId) || "Document",
        unitIndex,
        unitLabel,
        heading,
        snippet: content.replace(/\s+/g, " ").trim().slice(0, 140),
      });
    }
    const title = docTitleMap.get(docId) || "Document";
    numberedParts.push(
      `--- [${idx}] Doc: "${title}" | ${unitLabel}${heading ? ` | ${heading}` : ""} ---\n${content}`
    );
  };

  for (const ws of course.mastery.weakSpots
    .filter((w) => targetDocIds.includes(w.documentId))
    .slice(0, 3)) {
    const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 1);
    for (const c of chunks) {
      registerExcerpt(
        ws.documentId,
        c.unitIndex,
        c.unitLabel,
        c.heading,
        c.content
      );
    }
  }

  const perDoc = Math.max(1, Math.min(3, Math.ceil(9 / targetDocs.length)));
  for (const doc of targetDocs.slice(0, 8)) {
    const sampled = getStratifiedDocumentChunks(doc.id, perDoc);
    for (const c of sampled) {
      registerExcerpt(doc.id, c.unitIndex, c.unitLabel, c.heading, c.content);
    }
  }

  const docCatalog = targetDocs
    .map((d) => `- "${d.title}" (${d.role}, ${d.totalUnits} units)`)
    .join("\n");
  const weakSpotsSummary = course.mastery.weakSpots
    .filter((w) => targetDocIds.includes(w.documentId))
    .slice(0, 4)
    .map((w) => `- ${w.documentTitle} · ${w.unitLabel}`)
    .join("\n");

  const fastCfg = getActiveFastProvider(parsed.providerId);
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: generatedAudioScriptSchema,
    expectedType: "object",
    temperature: 0.5,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2800),
    prompt: buildCourseAudioScriptPrompt({
      courseTitle: course.title,
      length: parsed.length,
      focusPrompt: parsed.focusPrompt,
      docCatalog,
      numberedContext: truncateByBudget(numberedParts.join("\n\n"), 14_000),
      weakSpotsSummary,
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
