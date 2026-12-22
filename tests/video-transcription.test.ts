import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { importLibraryUrl, importUrlSchema, runSpeechStep, speechRequestSchema } from "@/features/library/server";
import * as providers from "@/lib/ai/provider-factory";
import * as network from "@/lib/security/safe-fetch";
import * as media from "@/lib/adapters/media";
import { searchChunksFts } from "@/lib/ai/retrieval";

const id = "aircAruvnKk";
const url = "https://www.youtube.com/watch?v=" + id;
const input = importUrlSchema.parse({ url, videoMode: "auto", folder: "Lectures" });
const run = (value: unknown, signal?: AbortSignal) => runSpeechStep(speechRequestSchema.parse(value), "en", signal);
const clip = { start: 180, end: 201 };
const cue = { startSeconds: 2, endSeconds: 6, text: "A short lesson" };
const fallback = { videoId: id, title: "Lesson", author: "Speaker", duration: 201, cues: [] };
const panel = vi.hoisted(() => vi.fn());
vi.mock("@/features/library/youtube-panel", () => ({ readPublicTranscript: panel }));

function response(cues = [cue], status = "complete", finishReason = "STOP") {
  return Response.json({ candidates: [{ finishReason, content: {
    role: "model", parts: [{ text: JSON.stringify({ status, cues }) }],
  } }] });
}

function setupModel() {
  vi.spyOn(providers, "getActiveVisionProvider").mockReturnValue({
    providerType: "google", model: "gemini-2.5-flash", apiKey: "test-fixture", baseUrl: "",
    options: providers.DEFAULT_PROVIDER_OPTIONS, maxTokens: 8192,
  } as providers.ResolvedProviderConfig);
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", request);
  return request;
}

describe("Video import and speech recognition", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-speech-"));
    vi.stubEnv("PAGEWISE_DATA_DIR", dir);
    resetDbForTests();
    panel.mockReset();
  });
  afterEach(() => {
    resetDbForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("recovers public transcript rows from an empty caption response before sending anything to AI", async () => {
    const request = setupModel();
    const html = JSON.stringify({ lengthSeconds: "201", getTranscriptEndpoint: {}, captionTracks: [
      { languageCode: "en", baseUrl: "https://www.youtube.com/api/timedtext?v=" + id },
    ] });
    vi.spyOn(network, "fetchExternalFollowingSafeRedirects")
      .mockResolvedValueOnce({ url: new URL(url), response: new Response(html) })
      .mockResolvedValueOnce({ url: new URL(url), response: new Response("") });
    panel.mockResolvedValueOnce([cue]);
    await run({ action: "begin", input });
    expect(panel).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
    expect(getDb().select().from(schema.documents).get()?.tagsJson).toContain("youtube-panel");
  });

  it("uses Gemini audio clips before chapter-only fallback, preserves the original timeline and indexes text", async () => {
    const request = setupModel();
    vi.spyOn(media, "fetchYouTubeTranscript").mockResolvedValue({ ...fallback, cues: [cue], chaptersOnly: true });
    request.mockResolvedValueOnce(response()).mockResolvedValueOnce(response([{ ...cue, text: "Gradient descent" }]));
    const result = await importLibraryUrl(input);
    expect(request).toHaveBeenCalledTimes(2);
    const body = JSON.parse(String(request.mock.calls[1][1]?.body));
    expect(body.contents[0].parts[0]).toMatchObject({
      fileData: { mimeType: "video/mp4", fileUri: url },
      videoMetadata: { startOffset: "180s", endOffset: "201s" },
    });
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc).toMatchObject({ folder: "Lectures", title: "Lesson", author: "Speaker", totalUnits: 2 });
    expect(doc.tagsJson).toContain("speech-to-text");
    expect(doc.tagsJson).not.toContain("youtube-chapters");
    expect(searchChunksFts(result.id, "Gradient descent", 3)[0].content).toContain("[03:02]");
  });

  it("commits once after a failed part is retried and rejects gaps in the plan", async () => {
    const request = setupModel();
    vi.spyOn(media, "fetchYouTubeTranscript").mockResolvedValue(fallback);
    const result = await run({ action: "begin", input });
    if (!("plan" in result) || !result.plan) throw new Error("Expected plan");
    const { plan } = result;
    expect(plan.clips).toEqual([{ start: 0, end: 180 }, clip]);
    request.mockResolvedValueOnce(response()).mockResolvedValueOnce(response([], "incomplete"))
      .mockResolvedValueOnce(response());
    const first = await run({ action: "clip", url, clip: plan.clips[0] });
    if (!("cues" in first)) throw new Error("Expected cues");
    await expect(run({ action: "clip", url, clip })).rejects.toThrow("03:00");
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
    const next = await run({ action: "clip", url, clip });
    if (!("cues" in next)) throw new Error("Expected cues");
    const finish = { action: "finish", input, plan, parts: [first.cues, next.cues] };
    await expect(run({ ...finish, parts: [first.cues] })).rejects.toThrow();
    await expect(run({ ...finish, plan: { ...plan, duration: 202 } })).rejects.toThrow();
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
    await run(finish);
    expect(getDb().select().from(schema.documents).all()).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("keeps caption-only, manual and no-AI modes free of speech requests", async () => {
    const request = setupModel();
    vi.spyOn(media, "fetchYouTubeTranscript").mockResolvedValue(fallback);
    for (const videoMode of ["free", "captions"] as const) {
      await expect(importLibraryUrl({ ...input, videoMode })).rejects.toMatchObject({ status: 422 });
    }
    await importLibraryUrl({ ...input, pastedText: "0:01\nHello" });
    expect(request).not.toHaveBeenCalled();
  });

  it("rejects incomplete, silent and invalid results without persisting an empty lesson", async () => {
    vi.spyOn(media, "fetchYouTubeTranscript").mockResolvedValue({ ...fallback, duration: 30 });
    const request = setupModel();
    for (const result of [
      response([], "silence"), response([cue], "incomplete"), response([{ ...cue, endSeconds: 31 }]),
      response([cue], "complete", "MAX_TOKENS"), response([]),
    ]) {
      request.mockResolvedValueOnce(result);
      await expect(importLibraryUrl(input)).rejects.toMatchObject({ status: 422 });
    }
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
  });

  it("checks the URL and clip bounds and propagates cancellation before model calls", async () => {
    const request = setupModel();
    expect(() => run({ action: "clip", clip, url: "https://example.org/video" })).toThrow();
    expect(() => run({ action: "clip", url, clip: { start: 1, end: 300 } })).toThrow();
    await expect(run({ action: "clip", clip, url }, AbortSignal.abort())).rejects.toMatchObject({ status: 408 });
    expect(request).not.toHaveBeenCalled();
  });
});
