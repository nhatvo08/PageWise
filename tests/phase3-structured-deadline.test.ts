import { describe, it, expect } from "vitest";
import { z } from "zod";
import { MockLanguageModelV3 } from "ai/test";
import { generateStructuredJson } from "@/lib/ai/structured";

describe("Phase 3 structured output total deadline", () => {
  it("does not start a second attempt after the shared deadline is consumed", async () => {
    let calls = 0;
    const slowModel = new MockLanguageModelV3({
      doGenerate: async ({ abortSignal }) => {
        calls += 1;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 500);
          const onAbort = () => {
            clearTimeout(timer);
            reject(new Error("aborted"));
          };
          if (abortSignal?.aborted) {
            onAbort();
            return;
          }
          abortSignal?.addEventListener("abort", onAbort, { once: true });
        });
        return {
          content: [{ type: "text", text: "{}" }],
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
          },
          warnings: [],
        };
      },
    });

    const started = Date.now();
    await expect(
      generateStructuredJson({
        model: slowModel,
        providerType: "openai",
        prompt: "Return {a: 1}",
        schema: z.object({ a: z.number() }),
        timeoutMs: 25,
      })
    ).rejects.toThrow();
    // Only the native attempt ran; the fallback/repair attempts did not get a
    // fresh timeout after the shared deadline expired.
    expect(calls).toBe(1);
    expect(Date.now() - started).toBeLessThan(300);
  });
});
