import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { cleanCueText, parseSrtOrVtt, type TranscriptCue } from "./subtitles";
import { extractYouTubeVideoId } from "./youtube-url";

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

interface Track {
  baseUrl: string;
  languageCode: string;
  kind?: string;
}

export function parseCaptionResponse(raw: string): TranscriptCue[] {
  const cues: TranscriptCue[] = [];
  function add(start: number, duration: number, value: string) {
    if (!Number.isFinite(start) || start < 0 || start > 604800) return;
    const text = cleanCueText(value);
    if (!text) return;
    const endSeconds = start + (Number.isFinite(duration) && duration > 0 ? duration : 4);
    cues.push({ startSeconds: start, endSeconds, text });
  }
  if (raw.trimStart().startsWith("WEBVTT")) return parseSrtOrVtt(raw);
  if (raw.trimStart().startsWith("{")) {
    const data = JSON.parse(raw);
    for (const event of data.events ?? []) {
      if (!Array.isArray(event.segs)) continue;
      add(event.tStartMs / 1000, event.dDurationMs / 1000,
        event.segs.map((segment: { utf8?: string }) => segment.utf8 ?? "").join(""));
    }
  } else {
    // Legacy timedtext uses seconds, srv3 paragraphs use milliseconds and nested spans.
    for (const [, tag, attrs, body] of raw.matchAll(/<(text|p)\s+([^>]*)>([\s\S]*?)<\/\1>/g)) {
      const ms = tag === "p";
      const start = (ms ? /\bt="([\d.]+)"/ : /\bstart="([\d.]+)"/).exec(attrs);
      const dur = (ms ? /\bd="([\d.]+)"/ : /\bdur="([\d.]+)"/).exec(attrs);
      const scale = ms ? 1000 : 1;
      add(Number(start?.[1]) / scale, Number(dur?.[1]) / scale,
        body.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""));
    }
  }
  return cues;
}

function publicChapters(html: string): TranscriptCue[] {
  const duration = Number(html.match(/"lengthSeconds":"(\d+)"/)?.[1]);
  const raw = extractJsonArrayAfterKey(html, '"chapters":');
  if (!raw || !duration || duration > 604800) return [];
  try {
    const entries: { chapterRenderer?: { title?: { simpleText?: string }; timeRangeStartMillis?: number } }[] = JSON.parse(raw);
    if (entries.length < 2 || entries.length > 500) return [];
    const chapters = entries.map(({ chapterRenderer: chapter }) => ({
      text: cleanCueText(chapter?.title?.simpleText ?? ""),
      startSeconds: Number(chapter?.timeRangeStartMillis) / 1000,
    }));
    const cues = chapters.map((chapter, index) => ({
      ...chapter, endSeconds: chapters[index + 1]?.startSeconds ?? duration,
    }));
    return cues.every(c => c.text && c.startSeconds >= 0 && c.startSeconds < c.endSeconds) ? cues : [];
  } catch {
    return [];
  }
}

export interface YouTubeSource {
  videoId: string;
  title: string;
  author: string;
  cues: TranscriptCue[];
  language?: string;
  auto?: boolean;
  chaptersOnly?: boolean;
  duration?: number;
  panelAvailable?: boolean;
  originalLanguage?: string;
}

export async function fetchYouTubeTranscript(
  videoUrl: string, locale: "vi" | "en" = "vi", language: "auto" | "vi" | "en" = "auto",
  parent?: AbortSignal, allowChapters = false, options: { metadata?: boolean; skipCaptions?: boolean } = {}
): Promise<YouTubeSource> {
  const videoId = extractYouTubeVideoId(videoUrl);
  if (!videoId) throw new Error("Invalid YouTube URL");
  const signal = AbortSignal.any([AbortSignal.timeout(24000), ...(parent ? [parent] : [])]);
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": locale,
    "Accept-Encoding": "gzip, deflate, br",
  };
  const { response } = await fetchExternalFollowingSafeRedirects(
    "https://www.youtube.com/watch?v=" + videoId,
    { headers, signal, maxResponseBytes: 10 * 1024 * 1024 }
  );
  if (!response.ok) throw new Error("YouTube unavailable");
  const html = await response.text();
  const title = cleanCueText((html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/\s*-\s*YouTube\s*$/i, "")) || "YouTube " + videoId;
  const author = cleanCueText(html.match(/"ownerChannelName":"([^"]+)"/)?.[1] ?? "");
  const duration = Number(html.match(/"lengthSeconds"\s*:\s*"?(\d+)/)?.[1]) || undefined;
  let tracks: Track[] = [];
  try {
    const parsed = JSON.parse(extractJsonArrayAfterKey(html, '"captionTracks":') ?? "[]");
    if (Array.isArray(parsed)) tracks = parsed;
  } catch {
    // The transcript panel may still be available even with incomplete metadata.
  }
  const lang = (track: Track) => track.languageCode.split("-")[0];
  const score = (track: Track) => (lang(track) === locale ? 0 : ["vi", "en"].includes(lang(track)) ? 2 : 4)
    + Number(track.kind === "asr");
  const originalLanguage = tracks.find(t => t?.kind === "asr")?.languageCode ?? tracks[0]?.languageCode;
  const metadata = { videoId, title, author, duration, originalLanguage,
    panelAvailable: tracks.length > 0 || /getTranscriptEndpoint|engagement-panel-searchable-transcript|showTranscriptEndpoint/i.test(html) };
  if (options.skipCaptions) return { ...metadata, cues: [] };
  const candidates = tracks.filter(t => t?.baseUrl && typeof t.languageCode === "string"
    && (language === "auto" || language === lang(t))).sort((a, b) => score(a) - score(b));
  for (const track of candidates.slice(0, 4)) {
    parent?.throwIfAborted();
    if (signal.aborted) break;
    try {
      const url = new URL(track.baseUrl);
      if (url.origin !== "https://www.youtube.com" || url.pathname !== "/api/timedtext"
        || (url.searchParams.has("v") && url.searchParams.get("v") !== videoId)) continue;
      const { response: captions } = await fetchExternalFollowingSafeRedirects(
        url.href, { headers, signal, maxResponseBytes: 5 * 1024 * 1024 }, 0
      );
      if (!captions.ok) continue;
      const cues = parseCaptionResponse(await captions.text());
      if (cues.length) return { ...metadata, cues, language: track.languageCode, auto: track.kind === "asr" };
    } catch {
      parent?.throwIfAborted();
    }
  }
  if (allowChapters && language === "auto") {
    const cues = publicChapters(html);
    if (cues.length) return { ...metadata, cues, chaptersOnly: true };
  }
  if (options.metadata) return { ...metadata, cues: [] };
  throw new Error("No readable public captions");
}
