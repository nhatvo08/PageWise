import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MockLanguageModelV3 } from "ai/test";
import {
  generateStructuredJson,
  stripReasoningAndOuterFence,
} from "@/lib/ai/structured";
import {
  DEFAULT_PROVIDER_OPTIONS,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";

function makeReasoningConfig(
  overrides?: Partial<ResolvedProviderConfig>
): ResolvedProviderConfig {
  return {
    id: "prov_test",
    name: "River Console",
    providerType: "openai-compatible",
    baseUrl: "https://api.example.com/v1",
    apiKey: "test-key",
    model: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
    embeddingModel: "",
    temperature: 0.3,
    maxTokens: 262_144,
    options: {
      ...DEFAULT_PROVIDER_OPTIONS,
      reasoningEffort: "high",
      isReasoningModelOverride: "enabled",
      supportsStructuredOutputOverride: "disabled",
    },
    ...overrides,
  };
}

describe("structured output reasoning recovery", () => {
  it("strips closed and unclosed reasoning tags outside JSON strings", () => {
    expect(
      stripReasoningAndOuterFence('<think>step 1</think>{"title":"Ok"}')
    ).toBe('{"title":"Ok"}');

    expect(
      stripReasoningAndOuterFence("<think>truncated reasoning without close")
    ).toBe("");

    expect(
      stripReasoningAndOuterFence(
        '{"title":"Literal <think> tag inside string"}'
      )
    ).toBe('{"title":"Literal <think> tag inside string"}');
  });

  it("reserves output token headroom for reasoning models and retries empty length-truncated responses", async () => {
    const capturedCalls: Array<{
      maxOutputTokens?: number;
      promptText: string;
      providerOptions?: Record<string, unknown>;
    }> = [];

    const model = new MockLanguageModelV3({
      doGenerate: async (options) => {
        const callIndex = capturedCalls.length;
        const promptText = options.prompt
          .map((m) =>
            Array.isArray(m.content)
              ? m.content
                  .map((p) => (p.type === "text" ? p.text : ""))
                  .join("")
              : ""
          )
          .join("\n");
        capturedCalls.push({
          maxOutputTokens: options.maxOutputTokens,
          promptText,
          providerOptions: options.providerOptions as Record<string, unknown>,
        });

        if (callIndex === 0) {
          return {
            content: [{ type: "text", text: "<think>still thinking..." }],
            finishReason: { unified: "length", raw: "length" },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 100, text: 0, reasoning: 100 },
            },
            warnings: [],
          };
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                title: "Study Guide",
                contentMarkdown: "Complete structured content grounded in course sources.",
              }),
            },
          ],
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 40, text: 40, reasoning: 0 },
          },
          warnings: [],
        };
      },
    });

    const result = await generateStructuredJson({
      model,
      providerType: "openai-compatible",
      providerConfig: makeReasoningConfig(),
      schema: z.object({
        title: z.string(),
        contentMarkdown: z.string(),
      }),
      maxOutputTokens: 3200,
      prompt: "Generate a study guide for the course.",
    });

    expect(result.repaired).toBe(true);
    expect(result.data.title).toBe("Study Guide");
    expect(capturedCalls).toHaveLength(2);
    // First attempt gets headroom beyond 3200 for reasoning tokens
    expect(capturedCalls[0].maxOutputTokens).toBeGreaterThanOrEqual(8192);
    // Retry attempt gets even more headroom and does not send empty BROKEN OUTPUT
    expect(capturedCalls[1].maxOutputTokens).toBeGreaterThan(
      capturedCalls[0].maxOutputTokens ?? 0
    );
    expect(capturedCalls[1].promptText).not.toContain("BROKEN OUTPUT:");
    expect(capturedCalls[1].promptText).toContain(
      "Generate a study guide for the course."
    );
    expect(
      (
        capturedCalls[1].providerOptions?.riverConsole as
          | { reasoningEffort?: string }
          | undefined
      )?.reasoningEffort
    ).toBe("low");
  });

  it("keeps trailing JSON schema instructions when repairing long prompts", async () => {
    const capturedPrompts: string[] = [];

    const model = new MockLanguageModelV3({
      doGenerate: async (options) => {
        const promptText = options.prompt
          .map((m) =>
            Array.isArray(m.content)
              ? m.content
                  .map((p) => (p.type === "text" ? p.text : ""))
                  .join("")
              : ""
          )
          .join("\n");
        capturedPrompts.push(promptText);

        if (capturedPrompts.length === 1) {
          return {
            content: [{ type: "text", text: '{"title": "Only title"}' }],
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 10, text: 10, reasoning: 0 },
            },
            warnings: [],
          };
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                title: "Repaired Title",
                contentMarkdown: "Full repaired markdown body.",
              }),
            },
          ],
          finishReason: { unified: "stop", raw: "stop" },
          usage: {
            inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 20, text: 20, reasoning: 0 },
          },
          warnings: [],
        };
      },
    });

    const longContext = "Excerpt line. ".repeat(300);
    const prompt = `Create a learning artifact.\n${longContext}\nUNIQUE_SCHEMA_MARKER: {"title": string, "contentMarkdown": string}`;

    const result = await generateStructuredJson({
      model,
      providerType: "openai-compatible",
      schema: z.object({
        title: z.string(),
        contentMarkdown: z.string(),
      }),
      prompt,
    });

    expect(result.repaired).toBe(true);
    expect(result.data.title).toBe("Repaired Title");
    expect(capturedPrompts).toHaveLength(2);
    expect(capturedPrompts[1]).toContain("UNIQUE_SCHEMA_MARKER");
  });
});
