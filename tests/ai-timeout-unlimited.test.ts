import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import { combineAbortSignals } from "@/lib/ai/abort";
import { combineSignals } from "@/lib/ai/json-repair";
import {
  createLongTimeoutFetch,
  needsLongTimeoutFetch,
} from "@/lib/ai/long-timeout-fetch";
import {
  DEFAULT_PROVIDER_OPTIONS,
  aiProviderOptionsPatchSchema,
  aiProviderOptionsSchema,
  getEffectiveTimeoutMs,
  isUnlimitedTimeout,
} from "@/lib/ai/provider-options";
import {
  createProvider,
  createProviderSchema,
  parseAppSettingsRecord,
  resolveAiTaskRuntime,
  runAiTaskWithFallback,
  saveAppSettings,
  updateProvider,
} from "@/features/settings/server";

describe("AI timeout unlimited & extended (up to 3600s)", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-timeout-test-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    delete process.env.PAGEWISE_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("accepts 0 (unlimited) and up to 3,600,000 ms in provider option schemas", () => {
    expect(aiProviderOptionsSchema.parse({ timeoutMs: 0 }).timeoutMs).toBe(0);
    expect(
      aiProviderOptionsSchema.parse({ timeoutMs: 1_800_000 }).timeoutMs
    ).toBe(1_800_000);
    expect(
      aiProviderOptionsSchema.parse({ timeoutMs: 3_600_000 }).timeoutMs
    ).toBe(3_600_000);
    expect(aiProviderOptionsSchema.parse({ timeoutMs: null }).timeoutMs).toBeNull();
    expect(
      aiProviderOptionsPatchSchema.parse({ timeoutMs: 0 }).timeoutMs
    ).toBe(0);

    expect(() => aiProviderOptionsSchema.parse({ timeoutMs: 1_000 })).toThrow();
    expect(() =>
      aiProviderOptionsSchema.parse({ timeoutMs: 3_600_001 })
    ).toThrow();
  });

  it("handles 0 (unlimited) and extended values in getEffectiveTimeoutMs", () => {
    expect(isUnlimitedTimeout(0)).toBe(true);
    expect(isUnlimitedTimeout(60_000)).toBe(false);
    expect(isUnlimitedTimeout(null)).toBe(false);

    expect(
      getEffectiveTimeoutMs(
        { options: { ...DEFAULT_PROVIDER_OPTIONS, timeoutMs: 0 } },
        60_000
      )
    ).toBe(0);
    expect(
      getEffectiveTimeoutMs(
        { options: { ...DEFAULT_PROVIDER_OPTIONS, timeoutMs: 1_800_000 } },
        60_000
      )
    ).toBe(1_800_000);
    expect(
      getEffectiveTimeoutMs(
        { options: { ...DEFAULT_PROVIDER_OPTIONS, timeoutMs: null } },
        0
      )
    ).toBe(0);
    expect(
      getEffectiveTimeoutMs(
        { options: { ...DEFAULT_PROVIDER_OPTIONS, timeoutMs: null } },
        240_000
      )
    ).toBe(240_000);
  });

  it("does not attach a timeout AbortSignal when timeoutMs <= 0", () => {
    expect(combineAbortSignals(undefined, 0)).toBeUndefined();
    expect(combineSignals(undefined, 0)).toBeUndefined();

    const controller = new AbortController();
    const combined = combineAbortSignals(controller.signal, 0);
    expect(combined).toBe(controller.signal);
    expect(combined?.aborted).toBe(false);
    controller.abort("manual-stop");
    expect(combined?.aborted).toBe(true);
  });

  it("parses Global aiRequestTimeoutSec and AI Task timeoutMs for 0 and 3600s", () => {
    expect(
      parseAppSettingsRecord({ aiRequestTimeoutSec: "0" }).aiRequestTimeoutSec
    ).toBe(0);
    expect(
      parseAppSettingsRecord({ aiRequestTimeoutSec: "3600" }).aiRequestTimeoutSec
    ).toBe(3600);
    expect(
      parseAppSettingsRecord({ aiRequestTimeoutSec: "9999" }).aiRequestTimeoutSec
    ).toBe(3600);
    expect(
      parseAppSettingsRecord({ aiRequestTimeoutSec: "5" }).aiRequestTimeoutSec
    ).toBe(10);

    const routing = parseAppSettingsRecord({
      aiTaskRouting: JSON.stringify({
        readerChat: { timeoutMs: 0 },
        standaloneChat: { timeoutMs: 1_800_000 },
      }),
    }).aiTaskRouting;
    expect(routing.readerChat?.timeoutMs).toBe(0);
    expect(routing.standaloneChat?.timeoutMs).toBe(1_800_000);
  });

  it("resolves Task > Provider > Global timeout precedence with unlimited inheritance", () => {
    const provider = createProvider(
      createProviderSchema.parse({
        name: "Test OpenAI",
        providerType: "openai",
        apiKey: "sk-test-key",
        model: "gpt-4o",
        isDefaultChat: true,
        options: { timeoutMs: null },
      })
    );

    // 1. Global = 0 (unlimited) -> inherited by tasks & propagated to config
    saveAppSettings({ aiRequestTimeoutSec: 0 });
    const runtimeGlobalUnlimited = resolveAiTaskRuntime("readerChat");
    expect(runtimeGlobalUnlimited.timeoutMs).toBe(0);
    expect(runtimeGlobalUnlimited.fieldSources.timeoutMs).toBe("global");
    expect(runtimeGlobalUnlimited.config?.options.timeoutMs).toBe(0);

    // 2. Provider = 600s overrides Global = 0
    updateProvider(provider.id, {
      options: { timeoutMs: 600_000 },
    });
    const runtimeProviderOverride = resolveAiTaskRuntime("readerChat");
    expect(runtimeProviderOverride.timeoutMs).toBe(600_000);
    expect(runtimeProviderOverride.fieldSources.timeoutMs).toBe("provider");

    // 3. Task = 0 overrides Provider = 600s and Global = 60s
    saveAppSettings({
      aiRequestTimeoutSec: 60,
      aiTaskRouting: JSON.stringify({ readerChat: { timeoutMs: 0 } }),
    });
    const runtimeTaskUnlimited = resolveAiTaskRuntime("readerChat");
    expect(runtimeTaskUnlimited.timeoutMs).toBe(0);
    expect(runtimeTaskUnlimited.config?.options.timeoutMs).toBe(0);
  });

  it("runs executeTask without timing out when timeoutMs is 0 and respects manual abort", async () => {
    createProvider(
      createProviderSchema.parse({
        name: "Test OpenAI",
        providerType: "openai",
        apiKey: "sk-test-key",
        model: "gpt-4o",
        isDefaultChat: true,
        options: { timeoutMs: 0 },
      })
    );

    const result = await runAiTaskWithFallback(
      "readerChat",
      {},
      async ({ runtime, signal }) => {
        expect(runtime.timeoutMs).toBe(0);
        expect(signal.aborted).toBe(false);
        return "completed-ok";
      }
    );
    expect(result).toBe("completed-ok");

    const manualAbort = new AbortController();
    manualAbort.abort(new DOMException("User stopped", "AbortError"));
    await expect(
      runAiTaskWithFallback(
        "readerChat",
        { signal: manualAbort.signal },
        async () => "never"
      )
    ).rejects.toThrow();
  });

  it("selects long-timeout HTTP fetch for 0 and >300s and streams responses cleanly", async () => {
    expect(needsLongTimeoutFetch(0)).toBe(true);
    expect(needsLongTimeoutFetch(300_001)).toBe(true);
    expect(needsLongTimeoutFetch(300_000)).toBe(false);
    expect(needsLongTimeoutFetch(60_000)).toBe(false);
    expect(needsLongTimeoutFetch(null)).toBe(false);

    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, echoed: body }));
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const longFetch = createLongTimeoutFetch(0);
      const res = await longFetch(`http://127.0.0.1:${port}/v1/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hello: "world" }),
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as { ok: boolean; echoed: string };
      expect(json.ok).toBe(true);
      expect(json.echoed).toContain("world");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
