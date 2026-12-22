export { extractYouTubeVideoId } from "./youtube-url";
export { fetchYouTubeTranscript, extractJsonArrayAfterKey } from "./youtube-captions";
import { cleanFileTitle } from "./types";

import { formatTimestamp, parseTranscriptText, type TranscriptCue } from "./subtitles";
export { formatTimestamp, parseTranscriptText, parseSrtOrVtt, type TranscriptCue } from "./subtitles";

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
