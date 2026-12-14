import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { encryptSecret, maskApiKey } from "@/lib/crypto";

const updateProviderSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  providerType: z
    .enum(["openai-compatible", "openai", "google", "anthropic"])
    .optional(),
  baseUrl: z.string().max(500).optional(),
  apiKey: z.string().max(500).optional(), // empty string = keep existing unless clearApiKey is true
  clearApiKey: z.boolean().optional(),
  model: z.string().min(1).max(200).optional(),
  embeddingModel: z.string().max(200).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(128).max(65536).optional(),
  isDefaultChat: z.boolean().optional(),
  isDefaultFast: z.boolean().optional(),
  isDefaultEmbedding: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateProviderSchema.parse(body);
    const db = getDb();

    const existing = db
      .select()
      .from(schema.aiProviders)
      .where(eq(schema.aiProviders.id, id))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }

    if (parsed.isDefaultChat) {
      db.update(schema.aiProviders)
        .set({ isDefaultChat: 0 })
        .where(eq(schema.aiProviders.isDefaultChat, 1))
        .run();
    }
    if (parsed.isDefaultFast) {
      db.update(schema.aiProviders)
        .set({ isDefaultFast: 0 })
        .where(eq(schema.aiProviders.isDefaultFast, 1))
        .run();
    }
    if (parsed.isDefaultEmbedding) {
      db.update(schema.aiProviders)
        .set({ isDefaultEmbedding: 0 })
        .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
        .run();
    }

    const updateValues: Partial<typeof schema.aiProviders.$inferInsert> = {
      updatedAt: Date.now(),
    };

    if (parsed.name !== undefined) updateValues.name = parsed.name.trim();
    if (parsed.providerType !== undefined)
      updateValues.providerType = parsed.providerType;
    if (parsed.baseUrl !== undefined) updateValues.baseUrl = parsed.baseUrl.trim();
    if (parsed.model !== undefined) updateValues.model = parsed.model.trim();
    if (parsed.embeddingModel !== undefined)
      updateValues.embeddingModel = parsed.embeddingModel.trim();
    if (parsed.temperature !== undefined)
      updateValues.temperature = parsed.temperature;
    if (parsed.maxTokens !== undefined) updateValues.maxTokens = parsed.maxTokens;
    if (parsed.isDefaultChat !== undefined)
      updateValues.isDefaultChat = parsed.isDefaultChat ? 1 : 0;
    if (parsed.isDefaultFast !== undefined)
      updateValues.isDefaultFast = parsed.isDefaultFast ? 1 : 0;
    if (parsed.isDefaultEmbedding !== undefined)
      updateValues.isDefaultEmbedding = parsed.isDefaultEmbedding ? 1 : 0;

    if (parsed.clearApiKey) {
      updateValues.apiKeyEncrypted = "";
      updateValues.apiKeyMasked = "";
    } else if (parsed.apiKey && parsed.apiKey.trim().length > 0) {
      updateValues.apiKeyEncrypted = encryptSecret(parsed.apiKey.trim());
      updateValues.apiKeyMasked = maskApiKey(parsed.apiKey.trim());
    }

    db.update(schema.aiProviders)
      .set(updateValues)
      .where(eq(schema.aiProviders.id, id))
      .run();

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  db.delete(schema.aiProviders).where(eq(schema.aiProviders.id, id)).run();
  return NextResponse.json({ ok: true });
}
