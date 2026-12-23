import fs from "fs";
import path from "path";
import { desc } from "drizzle-orm";
import { getCourseAudioDir, getDb, schema } from "@/db";
import { decryptSecret } from "@/lib/crypto";
import { normalizeProviderBaseUrl, type ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { createId } from "@/lib/utils";
import type { AudioDialogueTurn, AudioOverviewPayload } from "./schemas";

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

export async function synthesizeNarration(text:string){
 const candidate=findTtsCandidate(null);
 if(!candidate)return null;
 const turns:AudioDialogueTurn[]=[{speaker:"A",text,style:""}];
 return candidate.providerType==="google"?
 synthesizeGeminiMultiSpeakerTts({apiKey:candidate.apiKey,hosts:{a:"Alex",b:"Maya"},turns}):
 synthesizeOpenAiDialogueTts({apiKey:candidate.apiKey,baseUrl:candidate.baseUrl,turns});
}
