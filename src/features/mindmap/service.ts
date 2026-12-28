import { resolveAiTaskRuntime } from "@/features/settings/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  } from "@/lib/ai/provider-factory";
import {
  buildWholeDocumentContext,
  formatTocOutline,
  getChunksForUnit,
  hybridRetrieve,
} from "@/lib/ai/retrieval";
import {
  generateStructuredJson,
  repairMermaidWithAi,
  sanitizeMermaidDiagram,
} from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import type { SummaryFormat } from "@/contracts";
import {
  summaryOutSchema,
  type GenerateSummaryInput,
  type RepairMermaidInput,
} from "./schemas";
import { buildSummaryMindmapPrompt } from "./prompts";

export function listSummaries(documentId: string) {
  const db = getDb();
  return db
    .select()
    .from(schema.summaries)
    .where(eq(schema.summaries.documentId, documentId))
    .orderBy(desc(schema.summaries.updatedAt))
    .all();
}

export async function repairSummaryMermaid(parsed: RepairMermaidInput) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.summaries)
    .where(eq(schema.summaries.id, parsed.summaryId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Summary not found");
  }

  const providerCfg = resolveAiTaskRuntime("mindmap", { documentId: existing.documentId }).repairConfig;
  if (!providerCfg) {
    throw new ApiError(400, "No AI Provider configured.");
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const fixedCode = await repairMermaidWithAi(
    model,
    existing.mermaidCode,
    parsed.errorMessage,
    existing.scopeLabel
  );
  const now = Date.now();
  db.update(schema.summaries)
    .set({ mermaidCode: fixedCode, updatedAt: now })
    .where(eq(schema.summaries.id, existing.id))
    .run();

  return { ...existing, mermaidCode: fixedCode, updatedAt: now };
}

const SUMMARY_FORMAT_LABELS: Record<SummaryFormat, { vi: string; en: string }> = {
  overview: { vi: "Tổng quan", en: "Overview" },
  study_guide: { vi: "Study Guide", en: "Study Guide" },
  glossary: { vi: "Thuật ngữ", en: "Glossary" },
  cheatsheet: { vi: "Cheat Sheet", en: "Cheat Sheet" },
};

function buildSummaryScopeInfo(parsed: GenerateSummaryInput): {
  scopeKey: string;
  scopeLabel: string;
} {
  const baseScopeKey =
    parsed.scope === "book" ? "book" : `unit-${parsed.unitIndex}`;
  const scopeKey = `${baseScopeKey}:${parsed.format}:${parsed.locale}`;
  const unitWord = parsed.locale === "vi" ? "Mục" : "Unit";
  const formatLabel = SUMMARY_FORMAT_LABELS[parsed.format][parsed.locale];
  const scopeLabel =
    parsed.scope === "book"
      ? `${parsed.locale === "vi" ? "Toàn bộ tài liệu" : "Whole Document"} · ${formatLabel}`
      : `${unitWord} ${parsed.unitIndex} · ${formatLabel}`;
  return { scopeKey, scopeLabel };
}

async function resolveSummaryContextText(params: {
  doc: typeof schema.documents.$inferSelect;
  parsed: GenerateSummaryInput;
  model: ReturnType<typeof createLanguageModelFromConfig>;
}): Promise<string> {
  const { doc, parsed, model } = params;
  let contextText = "";
  if (parsed.scope === "unit") {
    let chunks = getChunksForUnit(doc.id, parsed.unitIndex);
    if (chunks.length === 0) {
      chunks = await hybridRetrieve(doc.id, doc.title, 6);
    }
    contextText = chunks
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 15000);
  } else {
    const whole = await buildWholeDocumentContext({
      documentId: doc.id,
      documentTitle: doc.title,
      mapModel: model,
      locale: parsed.locale,
    });
    contextText = whole.contextText;
  }

  if (!contextText.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Không tìm thấy nội dung văn bản trong phạm vi đã chọn để tạo sơ đồ & tóm tắt."
        : "No extractable text found in the selected scope to generate a summary."
    );
  }
  return contextText;
}

function saveGeneratedSummary(params: {
  documentId: string;
  scopeKey: string;
  scopeLabel: string;
  format: SummaryFormat;
  summaryMarkdown: string;
  mermaidCode: string;
}): {
  status: number;
  summary: typeof schema.summaries.$inferSelect;
} {
  const db = getDb();
  const { documentId, scopeKey, scopeLabel, format, summaryMarkdown, mermaidCode } = params;
  const now = Date.now();

  const existing = db
    .select()
    .from(schema.summaries)
    .where(
      and(
        eq(schema.summaries.documentId, documentId),
        eq(schema.summaries.scopeKey, scopeKey)
      )
    )
    .get();

  if (existing) {
    db.update(schema.summaries)
      .set({
        scopeLabel,
        format,
        sourceType: "ai",
        summaryMarkdown,
        mermaidCode,
        updatedAt: now,
      })
      .where(eq(schema.summaries.id, existing.id))
      .run();
    return {
      status: 200,
      summary: {
        ...existing,
        scopeLabel,
        format,
        sourceType: "ai",
        summaryMarkdown,
        mermaidCode,
        updatedAt: now,
      },
    };
  }

  const record = {
    id: createId("sum"),
    documentId,
    scopeKey,
    scopeLabel,
    format,
    sourceType: "ai",
    summaryMarkdown,
    mermaidCode,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.summaries).values(record).run();
  return { status: 201, summary: record };
}

export async function generateSummary(parsed: GenerateSummaryInput): Promise<{
  status: number;
  summary: typeof schema.summaries.$inferSelect;
}> {
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const { scopeKey, scopeLabel } = buildSummaryScopeInfo(parsed);

  if (!parsed.forceRegenerate) {
    const cached = db
      .select()
      .from(schema.summaries)
      .where(
        and(
          eq(schema.summaries.documentId, doc.id),
          eq(schema.summaries.scopeKey, scopeKey)
        )
      )
      .get();
    if (cached) return { status: 200, summary: cached };
  }

  const aiTask = resolveAiTaskRuntime("mindmap", { documentId: parsed.documentId, locale: parsed.locale });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      "No AI Provider configured. Please add one in Settings."
    );
  }

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const contextText = await resolveSummaryContextText({ doc, parsed, model });

  const tocOutline =
    parsed.scope === "book"
      ? formatTocOutline(doc.tocJson, 22, parsed.locale)
      : "";
  const tocBlock = tocOutline ? `\nDOCUMENT OUTLINE:\n${tocOutline}\n` : "";
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const { data: parsedOut } = await generateStructuredJson({
    model,
    repairModel: fastModel,
    providerConfig: providerCfg,
    prompt: buildSummaryMindmapPrompt({
      docTitle: doc.title,
      locale: parsed.locale,
      format: parsed.format,
      profilePrompt,
      tocBlock,
      contextText,
    }),
    schema: summaryOutSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: 3200,
  });

  const mermaidCode = sanitizeMermaidDiagram(parsedOut.mermaidCode, doc.title);
  return saveGeneratedSummary({
    documentId: doc.id,
    scopeKey,
    scopeLabel,
    format: parsed.format,
    summaryMarkdown: parsedOut.summaryMarkdown,
    mermaidCode,
  });
}
