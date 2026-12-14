import { NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  type ProviderType,
} from "@/lib/ai/provider-factory";

const testSchema = z.object({
  providerId: z.string().optional(),
  name: z.string().optional(),
  providerType: z
    .enum(["openai-compatible", "openai", "google", "anthropic"])
    .optional(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = testSchema.parse(body);

    let config = parsed.providerId
      ? getActiveChatProvider(parsed.providerId)
      : null;

    if (!config) {
      if (!parsed.providerType || !parsed.model) {
        return NextResponse.json(
          { error: "Provider type and model are required" },
          { status: 400 }
        );
      }
      config = {
        id: "test",
        name: parsed.name || "test",
        providerType: parsed.providerType as ProviderType,
        baseUrl: parsed.baseUrl || "",
        apiKey: parsed.apiKey || "",
        model: parsed.model,
        embeddingModel: "",
        temperature: 0.1,
        maxTokens: 64,
      };
    }

    const start = Date.now();
    const model = createLanguageModelFromConfig(config);
    const result = await generateText({
      model,
      prompt: "Reply with exactly: OK",
      maxOutputTokens: 32,
      temperature: 0,
    });

    return NextResponse.json({
      ok: true,
      latencyMs: Date.now() - start,
      reply: result.text.trim().slice(0, 100),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to connect to AI provider";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
