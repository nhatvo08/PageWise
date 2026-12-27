import type { z } from "zod";
import { chunkSections, ingestDocument, saveParsedDocument, type RenderedSection } from "@/lib/adapters";
import {
  buildTranscriptMarkdown, extractYouTubeVideoId, fetchYouTubeTranscript,
  formatTimestamp, parseTranscriptText, type TranscriptCue,
} from "@/lib/adapters/media";
import { enCommon } from "@/lib/i18n/locales/en/common";
import { formatCueTimestamp } from "@/lib/adapters/subtitles";
import { viCommon } from "@/lib/i18n/locales/vi/common";
import { ApiError } from "@/shared/api/route-handler";
import { documentName } from "./remote-document";
import type { importMediaSchema, VideoOptions } from "./schemas";
import { readPublicTranscript } from "./youtube-panel";
import { joinSpeechParts, makeSpeechPlan, transcribeClip } from "./speech";
import type { SpeechPlan, SpeechRequest } from "./speech-schemas";
import { analyzeVideo } from "./video-analysis";

type VideoCue = TranscriptCue & { heading?: string };
type MediaInput = z.output<typeof importMediaSchema> & VideoOptions;

function line(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

// Keep one unit per topic, with clean text for retrieval and no metadata-only first unit.
function studySections(cues: VideoCue[], windowSeconds: number): RenderedSection[] {
  const groups: VideoCue[][] = [];
  for (const cue of cues.toSorted((a, b) => a.startSeconds - b.startSeconds)) {
    const group = groups.at(-1);
    const prev = group?.at(-1);
    if (!cue.heading && prev && prev.text === cue.text && cue.startSeconds < prev.endSeconds) {
      prev.endSeconds = Math.max(prev.endSeconds, cue.endSeconds);
      continue;
    }
    const elapsed = group ? cue.startSeconds - group[0].startSeconds : 0;
    if (!group || cue.heading || elapsed >= windowSeconds ||
      (prev && (cue.startSeconds - prev.endSeconds >= 15 ||
        (elapsed >= windowSeconds * 0.8 && /[.!?。！？]$/.test(prev.text))))) {
      groups.push([cue]);
    } else group.push(cue);
  }
  return groups.map((group, i) => {
    const first = group[0];
    const last = group[group.length - 1];
    // Earlier sections stop at the next cue. The final one relies on its own end time.
    const end = i === groups.length - 1 ? formatCueTimestamp(last.endSeconds) : formatTimestamp(last.endSeconds);
    const unitLabel = formatTimestamp(first.startSeconds) + " – " + end;
    const heading = line(first.heading || first.text).slice(0, 84);
    const rows = group.map(c => "[" + formatCueTimestamp(c.startSeconds) + "] " + line(c.text));
    const content = rows.join("\n\n");
    return { unitIndex: i + 1, unitLabel, heading, content, plainText: first.heading && first.heading !== first.text ? heading + "\n" + content : content };
  });
}

type Locale = "vi" | "en";

async function resolveYouTubeSource(
  input: MediaInput,
  sourceUrl: string,
  tags: Set<string>,
  locale: Locale,
  messages: typeof viCommon | typeof enCommon,
  signal?: AbortSignal
): Promise<{ plan: SpeechPlan } | { title?: string; author: string; cues: VideoCue[] }> {
  const automatic = input.videoMode === "auto";
  const forceSpeech = input.videoMode === "speech";
  const chapters = automatic || input.videoMode === "free";
  const language = input.videoMode === "captions" || !input.videoMode ? input.captionLanguage : "auto";
  const source = await fetchYouTubeTranscript(sourceUrl, locale, language, signal, chapters, { metadata: true, skipCaptions: forceSpeech })
    .catch(() => { throw new ApiError(signal?.aborted ? 408 : 422, signal?.aborted ? messages.videoCancelled : messages.importUrlCaptions); });
  let cues: VideoCue[] = source.chaptersOnly || forceSpeech ? [] : source.cues;
  const original = typeof source.originalLanguage === "string" ? source.originalLanguage.split("-")[0] : null;
  // The public panel only guarantees the original language. Never silently substitute a different language.
  if (!forceSpeech && !cues.length && source.panelAvailable && (!language || language === "auto" || language === original)) {
    cues = await readPublicTranscript(source.videoId, signal);
    if (cues.length) tags.add("youtube-panel");
  }
  if (!cues.length && (automatic || forceSpeech)) {
    const plan = makeSpeechPlan({ title: input.videoTitle || input.title || source.title, author: source.author, duration: source.duration }, locale, forceSpeech || !source.chaptersOnly);
    if (plan) return { plan };
  }
  if (cues.length) {
    tags.add("transcript");
    if (source.auto) tags.add("auto-captions");
    if (source.language) tags.add("cc:" + source.language);
  } else if (source.chaptersOnly && chapters) {
    cues = source.cues.map(c => ({ ...c, heading: c.text }));
    tags.add("youtube-chapters");
  } else throw new ApiError(422, messages.importUrlCaptions);

  return { title: source.title, author: source.author, cues };
}

async function resolveMedia(input: MediaInput, locale: Locale, signal?: AbortSignal) {
  const messages = locale === "vi" ? viCommon : enCommon;
  const videoId = extractYouTubeVideoId(input.youtubeUrl ?? "");
  if (input.youtubeUrl && !videoId) throw new ApiError(400, messages.videoInvalid);
  const sourceUrl = videoId ? "https://www.youtube.com/watch?v=" + videoId : undefined;
  let title = input.videoTitle || input.title;
  let author = "";
  let cues: VideoCue[];
  const tags = mediaTags(input.tags);
  if (videoId) tags.add("youtube");
  if (input.transcriptText) {
    cues = parseTranscriptText(input.transcriptText);
    if (!cues.length) throw new ApiError(422, messages.videoNoTimes);
    tags.add("transcript");
  } else if (sourceUrl && input.videoMode === "gemini") {
    const analysis = await analyzeVideo(new URL(sourceUrl), locale, signal);
    title ||= analysis.title;
    cues = analysis.cues;
    tags.add("gemini-video");
  } else if (sourceUrl) {
    const yt = await resolveYouTubeSource(input, sourceUrl, tags, locale, messages, signal);
    if ("plan" in yt) return yt;
    title ||= yt.title;
    author = yt.author;
    cues = yt.cues;
  } else throw new ApiError(400, messages.videoInvalid);

  signal?.throwIfAborted();
  title = line(title || (videoId ? "YouTube " + videoId : "Lecture Transcript"));
  return { title, author, cues, tags, sourceUrl, videoId };
}

type Resolved = Exclude<Awaited<ReturnType<typeof resolveMedia>>, { plan: SpeechPlan }>;

async function saveMedia(input: MediaInput, media: Resolved, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { title, author, cues, tags, sourceUrl, videoId } = media;
  const { folder, windowSeconds } = input;
  const fileName = documentName(title, "md");
  if (!videoId) {
    const buffer = Buffer.from(buildTranscriptMarkdown({ title, cues, windowSeconds }));
    const result = await ingestDocument({ buffer, fileName, fileType: "md", folder, tags: [...tags] });
    return { ...result, cueCount: cues.length };
  }
  const sections = studySections(cues, windowSeconds);
  const toc = sections.map(s => ({
    id: "video-" + s.unitIndex, title: s.unitLabel + " · " + s.heading,
    unitIndex: s.unitIndex, level: 1, source: "native" as const,
  }));
  const buffer = Buffer.from(["# " + title, sourceUrl,
    ...sections.map((s, i) => "## " + toc[i].title + "\n\n" + s.content)].join("\n\n"));
  const result = await saveParsedDocument({ buffer, fileName, sourceUrl, folder, tags: [...tags] }, {
    title, author, fileType: "md", totalUnits: sections.length, sections, toc, chunks: chunkSections(sections),
  });
  return { ...result, cueCount: cues.length };
}

function mediaTags(tags: string[]) {
  const reserved = ["youtube-chapters", "gemini-video", "auto-captions", "speech-to-text", "youtube-panel"];
  return new Set(tags.filter(tag => !reserved.includes(tag)));
}

function saveSpeech(input: MediaInput, plan: SpeechPlan, parts: TranscriptCue[][], locale: Locale, signal?: AbortSignal) {
  const cues = joinSpeechParts(plan, parts, locale);
  const videoId = extractYouTubeVideoId(input.youtubeUrl ?? "");
  if (!videoId) throw new ApiError(400, (locale === "vi" ? viCommon : enCommon).videoInvalid);
  const tags = mediaTags(input.tags);
  for (const tag of ["youtube", "transcript", "speech-to-text"]) tags.add(tag);
  return saveMedia(input, {
    title: line(input.videoTitle || input.title || plan.title) || "YouTube " + videoId,
    author: line(plan.author), videoId, sourceUrl: "https://www.youtube.com/watch?v=" + videoId,
    tags, cues,
  }, signal);
}

// Same contract for existing API consumers. The interactive importer releases the
// workspace lock between clips and can retry a failed clip without redoing earlier ones.
export async function importMedia(input: MediaInput, locale: Locale, signal?: AbortSignal) {
  const result = await resolveMedia(input, locale, signal);
  if (!("plan" in result)) return saveMedia(input, result, signal);
  const parts: TranscriptCue[][] = [];
  for (const clip of result.plan.clips) {
    parts.push(await transcribeClip(input.youtubeUrl!, clip, locale, signal));
  }
  return saveSpeech(input, result.plan, parts, locale, signal);
}

export async function runSpeechStep(request: SpeechRequest, locale: Locale, signal?: AbortSignal) {
  if (request.action === "clip") return { cues: await transcribeClip(request.url, request.clip, locale, signal) };
  const input = { ...request.input, youtubeUrl: request.input.url, windowSeconds: 75 };
  if (request.action === "finish") return saveSpeech(input, request.plan, request.parts, locale, signal);
  const resolved = await resolveMedia(input, locale, signal);
  if ("plan" in resolved) return { plan: resolved.plan };
  return saveMedia(input, resolved, signal);
}
