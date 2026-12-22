import { and, asc, eq, inArray } from "drizzle-orm";
import { generateText } from "ai";
import { getDb, schema } from "@/db";
import { combineAbortSignals } from "@/lib/ai/abort";
import { getEffectiveMaxTokens } from "@/lib/ai/provider-factory";
import { formatTocOutline, truncateByBudget } from "@/lib/ai/retrieval";
import { ApiError } from "@/shared/api/route-handler";
import { type NoteAiInput } from "./schemas";
import { buildSynthesizeHighlightsPrompt } from "./prompts";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { LanguageModel } from "ai";

interface SynthesizeHighlightsArgs {
  doc: typeof schema.documents.$inferSelect;
  parsed: NoteAiInput;
  db: ReturnType<typeof getDb>;
  profilePrompt: string;
  model: LanguageModel;
  providerCfg: ResolvedProviderConfig;
  abortSignal: AbortSignal | undefined;
}

export async function synthesizeHighlights({ doc, parsed, db, profilePrompt, model, providerCfg, abortSignal }: SynthesizeHighlightsArgs) {
  const conditions = [eq(schema.highlights.documentId, doc.id)];
  if (parsed.unitIndex !== null && parsed.unitIndex !== undefined) {
    conditions.push(eq(schema.highlights.unitIndex, parsed.unitIndex));
  }
  if (parsed.highlightColor && parsed.highlightColor !== "all") {
    conditions.push(eq(schema.highlights.color, parsed.highlightColor));
  }
  if (parsed.highlightIds && parsed.highlightIds.length > 0) {
    conditions.push(inArray(schema.highlights.id, parsed.highlightIds));
  }

  const targets = db
    .select()
    .from(schema.highlights)
    .where(and(...conditions))
    .orderBy(asc(schema.highlights.unitIndex), asc(schema.highlights.createdAt))
    .all()
    .slice(0, 60);

  if (targets.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa có đoạn highlight nào khớp bộ lọc để AI tổng hợp."
        : "No highlights match the current filter to synthesize."
    );
  }

  const highlightsBlock = truncateByBudget(
    targets
      .map(
        (h, idx) =>
          `${idx + 1}. [${h.unitLabel || `Unit ${h.unitIndex}`} | unitIndex=${h.unitIndex} | color=${h.color}]\n"${h.selectedText.slice(0, 600)}"${h.note.trim() ? `\n  Learner note: ${h.note.trim().slice(0, 350)}` : ""}`
      )
      .join("\n\n"),
    14_000
  );

  const scopeLabel =
    parsed.unitIndex !== null && parsed.unitIndex !== undefined
      ? parsed.unitLabel ||
        (parsed.locale === "vi"
          ? `Mục ${parsed.unitIndex}`
          : `Section ${parsed.unitIndex}`)
      : parsed.highlightColor && parsed.highlightColor !== "all"
        ? parsed.locale === "vi"
          ? `Highlight màu ${parsed.highlightColor}`
          : `${parsed.highlightColor} highlights`
        : parsed.locale === "vi"
          ? `Toàn tài liệu (${targets.length} highlight)`
          : `Whole document (${targets.length} highlights)`;

  const tocOutline = formatTocOutline(doc.tocJson, 28, parsed.locale);
  const prompt = buildSynthesizeHighlightsPrompt({
    locale: parsed.locale,
    docTitle: doc.title,
    scopeLabel,
    profilePrompt,
    tocOutline,
    highlightsBlock,
  });

  const result = await generateText({
    model,
    prompt,
    temperature: 0.3,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2600),
    abortSignal: combineAbortSignals(abortSignal, 60_000),
  });

  const defaultTitle =
    parsed.locale === "vi"
      ? `Tổng hợp AI (${targets.length} highlight) — ${
          parsed.unitIndex ? parsed.unitLabel || `Mục ${parsed.unitIndex}` : doc.title
        }`.slice(0, 140)
      : `AI Synthesis (${targets.length} highlights) — ${
          parsed.unitIndex ? parsed.unitLabel || `Section ${parsed.unitIndex}` : doc.title
        }`.slice(0, 140);

  return {
    status: 200,
    body: {
      action: "synthesize_highlights",
      title: defaultTitle,
      markdown: result.text.trim(),
      count: targets.length,
    },
  };
}
