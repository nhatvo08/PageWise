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

// Keep subsecond cues distinct in stored transcripts, including round trips via paste.
export function formatCueTimestamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const remainder = ms % 1000;
  return formatTimestamp(ms / 1000) + (remainder ? "." + String(remainder).padStart(3, "0") : "");
}

export function parseTimestampToSeconds(raw: string): number {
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

export function cleanCueText(raw: string): string {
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

  const cues: TranscriptCue[] = [];
  // The YouTube "Show transcript" panel often copies the time onto its own line.
  const timestamp = /^\s*\[?((?:\d{1,3}:)?\d{1,3}:[0-5]\d(?:[.,]\d{1,3})?)\]?(?:\s*[-–:]\s*|\s+|$)(.*)$/;
  let start: number | undefined;
  let lines: string[] = [];
  function flush(next?: number) {
    if (start === undefined) return;
    const text = cleanCueText(lines.join(" "));
    if (text) cues.push({ startSeconds: start, endSeconds: next && next > start ? Math.min(next, start + 10) : start + 5, text });
  }
  for (const line of raw.split(/\r?\n/)) {
    const m = timestamp.exec(line);
    if (m) {
      const next = parseTimestampToSeconds(m[1]);
      flush(next);
      start = next;
      lines = [m[2]];
    } else if (start !== undefined) lines.push(line);
  }
  flush();
  return cues;
}
