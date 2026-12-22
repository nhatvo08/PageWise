import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { importLibraryUrl, importMedia, importMediaSchema, importUrlSchema } from "@/features/library/server";
import { extractYouTubeVideoId, parseTranscriptText } from "@/lib/adapters/media";
import { parseCaptionResponse } from "@/lib/adapters/youtube-captions";
import { searchChunksFts } from "@/lib/ai/retrieval";
import * as network from "@/lib/security/safe-fetch";
import * as providers from "@/lib/ai/provider-factory";
import * as ai from "ai";

vi.mock("ai", async importOriginal => ({
  ...await importOriginal<typeof import("ai")>(),
  generateText: vi.fn(),
}));

const id = "aircAruvnKk";
const url = "https://www.youtube.com/watch?v=" + id;
const source = "youtu.be/" + id + "?t=25";
const input = (extra = {}) => importUrlSchema.parse({ url: source, ...extra });
const track = (lang: string, kind = "") => ({
  languageCode: lang, kind, baseUrl: "https://www.youtube.com/api/timedtext?v=" + id + "&lang=" + lang + "&kind=" + kind,
});
const served = (body: string) => ({ response: new Response(body), url: new URL(url) });

describe("YouTube study sources", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-video-"));
    vi.stubEnv("PAGEWISE_DATA_DIR", dir);
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("recognizes only supported YouTube URLs", () => {
    for (const link of [url, source, "m.youtube.com/shorts/" + id, "youtube.com/live/" + id,
      "https://www.youtube-nocookie.com/embed/" + id, "music.youtube.com/watch?v=" + id]) {
      expect(extractYouTubeVideoId(link)).toBe(id);
    }
    for (const link of ["https://youtube.com.evil.test/watch?v=" + id, "https://youtu.be/a",
      "https://user@youtube.com/watch?v=" + id, "youtube.com/playlist?list=" + id]) {
      expect(extractYouTubeVideoId(link)).toBeNull();
    }
  });

  it("reads XML, srv3, WebVTT and JSON3, preserving segment timing and word spacing", () => {
    for (const body of [
      '<transcript><text dur="1.5" start="5.5">red &amp; blue</text></transcript>',
      '<timedtext><p t="5500" d="1500"><s>red</s><s t="500"> &amp; blue</s></p></timedtext>',
      "WEBVTT\n\n00:00:05.500 --> 00:00:07.000\nred &amp; blue",
      JSON.stringify({ events: [{ tStartMs: 5500, dDurationMs: 1500, segs: [{ utf8: "red" }, { utf8: " & blue" }] }] }),
    ]) expect(parseCaptionResponse(body)).toEqual([{ text: "red & blue", startSeconds: 5.5, endSeconds: 7 }]);
  });

  it("prioritizes the requested human track and falls back when it is empty", async () => {
    const tracks = [track("vi"), track("en", "asr"), track("en")];
    const fetch = vi.spyOn(network, "fetchExternalFollowingSafeRedirects")
      .mockResolvedValueOnce(served('<title>A &amp; B - YouTube</title>"ownerChannelName":"Channel","captionTracks":' + JSON.stringify(tracks)))
      .mockResolvedValueOnce(served(""))
      .mockResolvedValueOnce(served('<text start="5">Hello</text>'));
    const result = await importLibraryUrl(input({ captionLanguage: "en" }), "vi");
    expect(result.title).toBe("A & B");
    expect(fetch.mock.calls.map(call => call[0])).toEqual([url, tracks[2].baseUrl, tracks[1].baseUrl]);
    expect(getDb().select().from(schema.documents).get()).toMatchObject({
      sourceUrl: url, author: "Channel", tagsJson: '["youtube","transcript","auto-captions","cc:en"]',
    });
  });

  it("uses real chapters only in automatic mode and labels the limitation", async () => {
    const chapters = ["Intro", "Practice"].map((simpleText, i) => ({
      chapterRenderer: { title: { simpleText }, timeRangeStartMillis: i * 20000 },
    }));
    vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockImplementation(async () =>
      served(JSON.stringify({ lengthSeconds: "90", chapters })));
    await expect(importLibraryUrl(input({ videoMode: "captions" }))).rejects.toMatchObject({ status: 422 });
    expect((await importLibraryUrl(input({ videoMode: "auto" }))).totalUnits).toBe(2);
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.tagsJson).toBe('["youtube","youtube-chapters"]');
    expect(JSON.parse(doc.renderedJson!)[1].unitLabel).toBe("00:20 – 01:30");
  });

  it("never imports a watch page or a blank lesson on failure", async () => {
    const fetch = vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue(served('<title>Watch</title>'));
    await expect(importLibraryUrl(input({ url: "youtube.com/playlist?list=abc" }))).rejects.toMatchObject({ status: 400 });
    await expect(importLibraryUrl(input({ pastedText: "0:01\n0:02" }))).rejects.toMatchObject({ status: 422 });
    await expect(importLibraryUrl(input())).rejects.toMatchObject({ status: 422 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
  });

  it("indexes copied transcript lines and resumes at the same searchable unit", async () => {
    const fetch = vi.spyOn(network, "fetchExternalFollowingSafeRedirects");
    const pastedText = "0:00\nMở đầu\n0:03\nCông thức\nvà cách dùng\n[01:27] Vector calculus\n1:04:01\nSummary";
    expect(parseTranscriptText(pastedText).map(c => c.startSeconds)).toEqual([0, 3, 87, 3841]);
    const result = await importLibraryUrl(input({ pastedText, videoTitle: "Bài học", folder: "Study" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(result).toMatchObject({ totalUnits: 3, title: "Bài học", chunkCount: 3 });
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.folder).toBe("Study");
    expect(JSON.parse(doc.renderedJson!)[0].content).toBe("[00:00] Mở đầu\n\n[00:03] Công thức và cách dùng");
    expect(JSON.parse(doc.tocJson)[2].title).toContain("1:04:01");
    expect(searchChunksFts(result.id, "Vector calculus", 5)[0]).toMatchObject({ unitIndex: 2 });
  });

  it("preserves the media endpoint cue count and section interval", async () => {
    const result = await importMedia(importMediaSchema.parse({
      youtubeUrl: source, title: "Lesson", windowSeconds: 30,
      transcriptText: "1\n00:00:01,000 --> 00:00:25,000\nPart one\n\n2\n00:00:32,000 --> 00:00:39,000\nPart two",
    }), "en");
    expect(result).toMatchObject({ cueCount: 2, totalUnits: 2, title: "Lesson" });
  });

  it("only invokes Gemini when explicitly requested and stores its topics separately", async () => {
    const generate = vi.mocked(ai.generateText);
    await expect(importLibraryUrl(input({ videoMode: "gemini" }))).rejects.toMatchObject({ status: 400 });
    expect(generate).not.toHaveBeenCalled();
    vi.spyOn(providers, "getActiveVisionProvider").mockReturnValue({
      providerType: "google", model: "gemini-2.5-flash", options: providers.DEFAULT_PROVIDER_OPTIONS,
    } as providers.ResolvedProviderConfig);
    vi.spyOn(providers, "createLanguageModelFromConfig").mockReturnValue("google/gemini-2.5-flash");
    generate.mockResolvedValue({ output: { title: "Visual guide", sections: [
      { start: 0, end: 20, heading: "Plot", explanation: "Read axes." },
      { start: 20, end: 30, heading: "Slope", explanation: "Look at the tangent." },
    ] } } as unknown as Awaited<ReturnType<typeof ai.generateText>>);
    const result = await importLibraryUrl(input({ videoMode: "gemini" }));
    expect(result.totalUnits).toBe(2);
    expect(generate.mock.calls[0][0].messages?.[0].content).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "file", data: new URL(url) }),
    ]));
    expect(getDb().select().from(schema.documents).get()?.tagsJson).toBe('["youtube","gemini-video"]');
  });
});
