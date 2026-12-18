import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { cleanFileTitle } from "./types";

export interface TranscriptCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export function formatTimestamp(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function parseTimestampToSeconds(raw: string): number {
  const clean = raw.trim().replace(",", ".");
  const parts = clean.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

function cleanCueText(raw: string): string {
  return raw
    .replace(/<(?:\/?(?:b|i|u|s|font|span|br|c|v|ruby|rt|lang)(?:\.[\w-]+)*(?:\s+[^<>]*)?\/?|(?:\d+:)?\d{2}:\d{2}\.\d{3})>/gi, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses standard `.srt` and WebVTT `.vtt` subtitle files into ordered `TranscriptCue[]`.
 */
export function parseSrtOrVtt(raw: string): TranscriptCue[] {
  const normalized = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/^WEBVTT[^\n]*\n+/i, "")
    .trim();

  if (!normalized) return [];

  const blocks = normalized.split(/\n(?:[ \t]*\n)+/);
  const cues: TranscriptCue[] = [];
  const timeRangeRe =
    /(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/;

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    if (/^NOTE(?:[ \t]|$)/.test(lines[0])) continue;

    const timeLineIdx = lines.findIndex((l) => timeRangeRe.test(l));
    if (timeLineIdx === -1) continue;

    const match = timeRangeRe.exec(lines[timeLineIdx]);
    if (!match) continue;

    const startSeconds = parseTimestampToSeconds(match[1]);
    const endSeconds = Math.max(
      startSeconds,
      parseTimestampToSeconds(match[2])
    );
    const text = cleanCueText(lines.slice(timeLineIdx + 1).join(" "));
    if (!text) continue;

    cues.push({ startSeconds, endSeconds, text });
  }

  return cues;
}

/**
 * Parses pasted timestamped transcripts (e.g. `[00:01:25] text` or `01:25 text`)
 * and automatically delegates `.srt`/`.vtt` content to `parseSrtOrVtt`.
 */
export function parseTranscriptText(raw: string): TranscriptCue[] {
  if (/-->/.test(raw)) {
    const srtCues = parseSrtOrVtt(raw);
    if (srtCues.length > 0) return srtCues;
  }

  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const cues: TranscriptCue[] = [];
  const lineTsRe = /^\s*\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–:]?\s*(.+)$/;

  for (const line of lines) {
    const m = lineTsRe.exec(line);
    if (m) {
      const start = parseTimestampToSeconds(m[1]);
      const text = cleanCueText(m[2]);
      if (text) {
        cues.push({ startSeconds: start, endSeconds: start + 5, text });
      }
    } else if (cues.length > 0 && line.trim()) {
      cues[cues.length - 1].text = `${cues[cues.length - 1].text} ${cleanCueText(line)}`.trim();
    }
  }

  return cues;
}

/**
 * Extracts a 11-char YouTube video ID from standard watch, share, embed, or shorts URLs.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      const v = u.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if (
        (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") &&
        parts[1] &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts a balanced JSON array starting right after `keyPrefix` (e.g. `"captionTracks":`),
 * respecting nested arrays (`"runs":[...]`) and brackets inside JSON strings (`"English [CC]"`).
 */
export function extractJsonArrayAfterKey(
  source: string,
  keyPrefix: string
): string | null {
  const keyIdx = source.indexOf(keyPrefix);
  if (keyIdx < 0) return null;
  let start = keyIdx + keyPrefix.length;
  while (start < source.length && /\s/.test(source[start])) start++;
  if (source[start] !== "[") return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Fetches public YouTube captions/transcripts safely (SSRF-guarded) and parses XML/timedtext cues.
 */
export async function fetchYouTubeTranscript(videoUrl: string): Promise<{
  videoId: string;
  title: string;
  author: string;
  cues: TranscriptCue[];
}> {
  const videoId = extractYouTubeVideoId(videoUrl);
  if (!videoId) {
    throw new Error("Invalid YouTube URL");
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const { response: pageRes } = await fetchExternalFollowingSafeRedirects(
    canonicalUrl,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "vi,en-US;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(18_000),
    }
  );

  if (!pageRes.ok) {
    throw new Error(`Failed to fetch YouTube page (HTTP ${pageRes.status})`);
  }

  const html = await pageRes.text();
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title =
    cleanCueText((titleMatch?.[1] || "").replace(/\s*-\s*YouTube\s*$/i, "")) ||
    `YouTube ${videoId}`;

  const authorMatch = html.match(/"ownerChannelName":"([^"]+)"/);
  const author = authorMatch ? authorMatch[1] : "";

  const tracksJson = extractJsonArrayAfterKey(html, '"captionTracks":');
  if (!tracksJson) {
    throw new Error(
      "No public captions/transcript found for this YouTube video. You can still upload an .srt/.vtt subtitle file or paste the transcript."
    );
  }

  let tracks: Array<{
    baseUrl?: string;
    languageCode?: string;
    kind?: string;
  }>;
  try {
    tracks = JSON.parse(tracksJson);
  } catch {
    throw new Error(
      "Could not parse public caption metadata for this YouTube video. You can still upload an .srt/.vtt subtitle file or paste the transcript."
    );
  }

  if (!Array.isArray(tracks) || tracks.length === 0) {
    throw new Error("No caption tracks available for this YouTube video.");
  }

  // Prefer Vietnamese or English captions, preferring human captions over auto-generated
  const pickTrack =
    tracks.find((t) => t.languageCode?.startsWith("vi") && t.kind !== "asr") ||
    tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ||
    tracks.find((t) => t.languageCode?.startsWith("vi")) ||
    tracks.find((t) => t.languageCode?.startsWith("en")) ||
    tracks[0];

  if (!pickTrack?.baseUrl) {
    throw new Error("Caption track URL missing.");
  }

  const { response: captionRes } = await fetchExternalFollowingSafeRedirects(
    pickTrack.baseUrl,
    { signal: AbortSignal.timeout(15_000) }
  );
  if (!captionRes.ok) {
    throw new Error(`Failed to download captions (HTTP ${captionRes.status})`);
  }

  const xml = await captionRes.text();
  const cues: TranscriptCue[] = [];
  const textTagRe = /<text\s+start="([^"]+)"(?:\s+dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = textTagRe.exec(xml)) !== null) {
    const start = Number(m[1]) || 0;
    const dur = Number(m[2]) || 4;
    const text = cleanCueText(m[3]);
    if (text) {
      cues.push({ startSeconds: start, endSeconds: start + dur, text });
    }
  }

  if (cues.length === 0) {
    throw new Error("Downloaded caption track was empty.");
  }

  return { videoId, title, author, cues };
}

/**
 * Groups timestamped transcript cues into 60–90 second study sections formatted as Markdown
 * so every timestamp segment becomes a navigable TOC unit for Reader, RAG, Quiz, and Flashcards.
 */
export function buildTranscriptMarkdown(params: {
  title: string;
  author?: string;
  sourceUrl?: string;
  youtubeVideoId?: string | null;
  cues: TranscriptCue[];
  windowSeconds?: number;
}): string {
  const windowSec = Math.max(30, Math.min(180, params.windowSeconds ?? 75));
  const sorted = [...params.cues].sort(
    (a, b) => a.startSeconds - b.startSeconds
  );

  const lines: string[] = [`# ${params.title || "Video Transcript"}`, ""];
  if (params.author) {
    lines.push(`*Speaker / Channel: ${params.author}*`);
  }
  if (params.sourceUrl) {
    lines.push(`*Source: ${params.sourceUrl}*`);
  }
  lines.push("");

  if (sorted.length === 0) {
    return lines.join("\n");
  }

  let bucketStart = sorted[0].startSeconds;
  let bucketEnd = sorted[0].endSeconds;
  let bucketCues: TranscriptCue[] = [];

  const flushBucket = () => {
    if (bucketCues.length === 0) return;
    const startLabel = formatTimestamp(bucketStart);
    const endLabel = formatTimestamp(bucketEnd);
    const preview = bucketCues[0].text.slice(0, 56);
    const jumpLink = params.youtubeVideoId
      ? ` ([▶ ${startLabel}](https://www.youtube.com/watch?v=${params.youtubeVideoId}&t=${Math.floor(bucketStart)}s))`
      : "";

    lines.push(`## ${startLabel} – ${endLabel} · ${preview}`);
    if (jumpLink) {
      lines.push(jumpLink.trim(), "");
    }

    const joined = bucketCues
      .map((c) => `**[${formatTimestamp(c.startSeconds)}]** ${c.text}`)
      .join("\n\n");
    lines.push(joined, "");
  };

  for (const cue of sorted) {
    if (
      bucketCues.length > 0 &&
      cue.startSeconds - bucketStart >= windowSec
    ) {
      flushBucket();
      bucketStart = cue.startSeconds;
      bucketEnd = cue.endSeconds;
      bucketCues = [cue];
    } else {
      bucketCues.push(cue);
      bucketEnd = Math.max(bucketEnd, cue.endSeconds);
    }
  }
  flushBucket();

  return lines.join("\n");
}

export function convertSubtitleBufferToMarkdown(
  buffer: Buffer,
  fileName: string
): { markdown: string; title: string; cueCount: number } {
  const raw = buffer.toString("utf8");
  const cues = parseTranscriptText(raw);
  const title = cleanFileTitle(fileName);
  const markdown = buildTranscriptMarkdown({ title, cues });
  return { markdown, title, cueCount: cues.length };
}
