import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/notes/ai/route";
import { getDb, resetDbForTests, schema } from "@/db";
import { createProvider, createProviderSchema, saveAppSettings } from "@/features/settings/server";
import { apiFetch } from "@/shared/api/http-client";
import { formatErrorResponse, withApiHandler } from "@/shared/api/route-handler";

const upstream = vi.fn<typeof fetch>();
let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "pagewise-note-ai-"));
  vi.stubEnv("PAGEWISE_DATA_DIR", directory);
  resetDbForTests();
  vi.stubGlobal("fetch", upstream);
  saveAppSettings({ aiMaxRetries: 0 });
});

afterEach(() => {
  resetDbForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  upstream.mockReset();
  rmSync(directory, { recursive: true, force: true });
});

function provider(name = "Primary", structured = false) {
  return createProvider(createProviderSchema.parse({
    name, model: name + "-model", providerType: "openai-compatible",
    baseUrl: "https://" + name.toLowerCase() + ".example/v1",
    isDefaultChat: name === "Primary",
    options: { supportsStructuredOutputOverride: structured ? "enabled" : "auto" },
  }));
}

function request(action = "explain_selection", locale = "vi", signal?: AbortSignal) {
  return POST(new Request("http://localhost/api/notes/ai", {
    method: "POST", signal,
    body: JSON.stringify({ action, content: "private note", selectedText: "private text", locale }),
  }));
}

function completion(content: string) {
  return Response.json({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] });
}

function sent(index: number) {
  return JSON.parse(String(upstream.mock.calls[index][1]?.body));
}

describe("Note AI provider resilience", () => {
  it("unwraps exhausted SDK retries and keeps raw request and gateway details private", async () => {
    provider();
    saveAppSettings({ aiMaxRetries: 1 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    upstream.mockImplementation(async () => new Response("upstream connect error", { status: 503 }));
    const result = await request();
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(result.status).toBe(503);
    expect(result.headers.get("cache-control")).toContain("no-store");
    const body = await result.json();
    expect(body).toEqual({ error: expect.stringContaining("tạm thời") });
    expect(JSON.stringify(body)).not.toMatch(/private|upstream|example|AI_RetryError/);
    expect(log).not.toHaveBeenCalled();
  }, 15000);

  it("uses configured task routing and only the ordered backups on a temporary failure", async () => {
    const primary = provider();
    const custom = provider("Custom");
    const backup = provider("Backup");
    saveAppSettings({
      aiTaskRouting: JSON.stringify({ noteAi: { providerId: custom.id, model: "special" } }),
      aiFallbackChain: JSON.stringify([custom.id, backup.id, primary.id]),
    });
    upstream.mockResolvedValueOnce(new Response("gateway", { status: 503 }))
      .mockResolvedValueOnce(completion("Explanation"));
    const result = await request();
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ action: "explain_selection", markdown: "Explanation" });
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(sent(0).model).toBe("special");
    expect(sent(1).model).toBe("Backup-model");
    expect(sent(0).response_format).toBeUndefined();
  });

  it.each([[401, 502], [403, 502], [429, 429], [504, 504]])(
    "returns a safe English error for HTTP %i", async (status, expected) => {
      provider();
      if (status === 401 || status === 403) {
        saveAppSettings({ aiFallbackChain: JSON.stringify([provider("Backup").id]) });
      }
      upstream.mockResolvedValueOnce(new Response("private response", { status }));
      const result = await request("summarize", "en");
      expect(result.status).toBe(expected);
      expect((await result.json()).error).toMatch(/AI/);
      expect(upstream).toHaveBeenCalledTimes(1);
    }
  );

  it("sends a native schema only when enabled and falls back on schema rejection", async () => {
    provider("Primary", true);
    upstream.mockResolvedValueOnce(new Response("response_format unsupported", { status: 400 }))
      .mockResolvedValueOnce(completion('{"score":86,"feedbackMarkdown":"A clear explanation."}'));
    const result = await request("feynman_check");
    expect(result.status).toBe(200);
    expect((await result.json()).score).toBe(86);
    expect(sent(0).response_format.type).toBe("json_schema");
    expect(sent(1).response_format).toBeUndefined();
  });

  it("does not double the retry budget by switching to plain text on a 503", async () => {
    provider("Primary", true);
    upstream.mockImplementation(async () => new Response("unavailable", { status: 503 }));
    expect((await request("feynman_check")).status).toBe(503);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("validates plain JSON and rejects unusable results after repair", async () => {
    provider();
    upstream.mockImplementation(async () => completion("invalid"));
    expect((await request("feynman_check")).status).toBe(502);
    expect(sent(0).response_format).toBeUndefined();
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("never replaces note text with an empty completion", async () => {
    provider();
    upstream.mockResolvedValueOnce(completion("  "));
    expect((await request()).status).toBe(502);
  });

  it("persists cards exactly once after a rate-limited primary", async () => {
    provider();
    saveAppSettings({ aiFallbackChain: JSON.stringify([provider("Backup").id]) });
    const db = getDb();
    db.insert(schema.documents).values({
      id: "doc", title: "Test", fileType: "md", fileName: "test.md",
      filePath: "test.md", createdAt: 1, lastOpenedAt: 1,
    }).run();
    upstream.mockResolvedValueOnce(new Response("quota", { status: 429 }))
      .mockResolvedValueOnce(completion('[{"front":"Question","back":"Answer"}]'));
    const result = await POST(new Request("http://localhost/api/notes/ai", {
      method: "POST",
      body: JSON.stringify({ action: "generate_flashcards", documentId: "doc", content: "Test note" }),
    }));
    expect(result.status).toBe(201);
    expect(db.select().from(schema.flashcards).all()).toHaveLength(1);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("keeps the app language on shared AI error responses", async () => {
    const handler = withApiHandler(async (req: Request) => {
      expect(req.headers.get("Accept-Language")).toBe("vi");
      throw Object.assign(new Error("private"), { name: "AI_APICallError", statusCode: 503 });
    });
    upstream.mockImplementation(async (url, init) => handler(new Request(url, init)));
    await expect(apiFetch("http://localhost/api/test", {
      method: "POST", body: { locale: "vi" },
    })).rejects.toMatchObject({ status: 503, message: expect.stringContaining("tạm thời") });
  });

  it("does not contact any provider on cancellation", async () => {
    provider();
    saveAppSettings({ aiFallbackChain: JSON.stringify([provider("Backup").id]) });
    expect((await request("refine", "en", AbortSignal.abort())).status).toBe(408);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("handles nested SDK failures on other API routes too", async () => {
    const response = formatErrorResponse({
      name: "AI_RetryError",
      lastError: { name: "AI_APICallError", statusCode: 503, responseBody: "private" },
    });
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatch(/temporarily unavailable/);
  });
});
