import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createLanguageModelFromConfig,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";

const followupsSchema = z.object({
  documentId: z.string().min(1),
  userMessage: z.string().min(1).max(2000),
  assistantMessage: z.string().min(1).max(6000),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  providerId: z.string().optional(),
});

const outSchema = z.object({
  suggestions: z.array(z.string().min(4).max(160)).min(1).max(3),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = followupsSchema.parse(body);

    const providerCfg = getActiveFastProvider(parsed.providerId);
    if (!providerCfg) {
      return NextResponse.json({ suggestions: [] });
    }

    const db = getDb();
    const doc = db
      .select({ title: schema.documents.title })
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();

    const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const model = createLanguageModelFromConfig(providerCfg);

    const { data } = await generateStructuredJson({
      model,
      schema: outSchema,
      expectedType: "object",
      temperature: 0.4,
      maxOutputTokens: 320,
      prompt: `Based on the study exchange below about "${doc?.title || "the document"}", suggest 3 short, high-value follow-up questions in ${lang} that help the learner think deeper (e.g., ask for a counter-example, practical application, contrast with a related idea, or edge case).
Each question should be concise (< 95 chars).
Return ONLY valid JSON: {"suggestions": ["...", "...", "..."]}

USER ASKED:
${parsed.userMessage.slice(0, 600)}

TUTOR ANSWERED:
${parsed.assistantMessage.slice(0, 1800)}`,
    });

    return NextResponse.json({ suggestions: data.suggestions.slice(0, 3) });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
