import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { encryptSecret, maskApiKey } from "@/lib/crypto";

const createProviderSchema = z.object({
  name: z.string().min(1).max(100),
  providerType: z.enum(["openai-compatible", "openai", "google", "anthropic"]),
  baseUrl: z.string().max(500).optional().default(""),
  apiKey: z.string().max(500).optional().default(""),
  model: z.string().min(1).max(200),
  embeddingModel: z.string().max(200).optional().default(""),
  temperature: z.number().min(0).max(2).optional().default(0.4),
  maxTokens: z.number().int().min(128).max(65536).optional().default(2048),
  isDefaultChat: z.boolean().optional().default(false),
  isDefaultFast: z.boolean().optional().default(false),
  isDefaultEmbedding: z.boolean().optional().default(false),
});

export async function GET() {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.aiProviders)
    .orderBy(desc(schema.aiProviders.isDefaultChat), desc(schema.aiProviders.updatedAt))
    .all();

  const providers = rows.map((r) => ({
    id: r.id,
    name: r.name,
    providerType: r.providerType,
    baseUrl: r.baseUrl,
    apiKeyMasked: r.apiKeyMasked,
    hasApiKey: Boolean(r.apiKeyEncrypted),
    model: r.model,
    embeddingModel: r.embeddingModel,
    temperature: r.temperature,
    maxTokens: r.maxTokens,
    isDefaultChat: r.isDefaultChat === 1,
    isDefaultFast: r.isDefaultFast === 1,
    isDefaultEmbedding: r.isDefaultEmbedding === 1,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  return NextResponse.json({ providers });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createProviderSchema.parse(body);
    const db = getDb();
    const now = Date.now();

    const existingCount = db.select().from(schema.aiProviders).all().length;
    const shouldBeDefaultChat = parsed.isDefaultChat || existingCount === 0;
    const shouldBeDefaultFast = parsed.isDefaultFast;
    const shouldBeDefaultEmbedding =
      parsed.isDefaultEmbedding && Boolean(parsed.embeddingModel);

    if (shouldBeDefaultChat) {
      db.update(schema.aiProviders)
        .set({ isDefaultChat: 0 })
        .where(eq(schema.aiProviders.isDefaultChat, 1))
        .run();
    }
    if (shouldBeDefaultFast) {
      db.update(schema.aiProviders)
        .set({ isDefaultFast: 0 })
        .where(eq(schema.aiProviders.isDefaultFast, 1))
        .run();
    }
    if (shouldBeDefaultEmbedding) {
      db.update(schema.aiProviders)
        .set({ isDefaultEmbedding: 0 })
        .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
        .run();
    }

    const id = createId("prov");
    const apiKeyEncrypted = parsed.apiKey ? encryptSecret(parsed.apiKey) : "";
    const apiKeyMasked = parsed.apiKey ? maskApiKey(parsed.apiKey) : "";

    db.insert(schema.aiProviders)
      .values({
        id,
        name: parsed.name.trim(),
        providerType: parsed.providerType,
        baseUrl: parsed.baseUrl.trim(),
        apiKeyEncrypted,
        apiKeyMasked,
        model: parsed.model.trim(),
        embeddingModel: parsed.embeddingModel.trim(),
        temperature: parsed.temperature,
        maxTokens: parsed.maxTokens,
        isDefaultChat: shouldBeDefaultChat ? 1 : 0,
        isDefaultFast: shouldBeDefaultFast ? 1 : 0,
        isDefaultEmbedding: shouldBeDefaultEmbedding ? 1 : 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
