import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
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

const generateSummarySchema = z.object({
  documentId: z.string().min(1),
  scope: z.enum(["unit", "book"]).optional().default("book"),
  format: z
    .enum(["overview", "study_guide", "glossary", "cheatsheet"])
    .optional()
    .default("overview"),
  unitIndex: z.number().int().min(1).optional().default(1),
  forceRegenerate: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const repairMermaidSchema = z.object({
  action: z.literal("repair_mermaid"),
  summaryId: z.string().min(1),
  errorMessage: z.string().max(1000).optional().default("Syntax error"),
});

const summaryOutSchema = z.object({
  summaryMarkdown: z.string().min(20),
  mermaidCode: z.string().min(10),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    return NextResponse.json({ error: "documentId required" }, { status: 400 });
  }
  const db = getDb();
  const rows = db
    .select()
    .from(schema.summaries)
    .where(eq(schema.summaries.documentId, documentId))
    .orderBy(desc(schema.summaries.updatedAt))
    .all();

  return NextResponse.json({ summaries: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Auto-repair Mermaid diagram with AI
    if (body?.action === "repair_mermaid") {
      const parsed = repairMermaidSchema.parse(body);
      const db = getDb();
      const existing = db
        .select()
        .from(schema.summaries)
        .where(eq(schema.summaries.id, parsed.summaryId))
        .get();
      if (!existing) {
        return NextResponse.json(
          { error: "Summary not found" },
          { status: 404 }
        );
      }

      const providerCfg = getActiveFastProvider() || getActiveChatProvider();
      if (!providerCfg) {
        return NextResponse.json(
          { error: "No AI Provider configured." },
          { status: 400 }
        );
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

      return NextResponse.json({
        summary: { ...existing, mermaidCode: fixedCode, updatedAt: now },
      });
    }

    const parsed = generateSummarySchema.parse(body);
    const db = getDb();

    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const baseScopeKey =
      parsed.scope === "book" ? "book" : `unit-${parsed.unitIndex}`;
    const scopeKey = `${baseScopeKey}:${parsed.format}`;

    const formatLabels: Record<
      "overview" | "study_guide" | "glossary" | "cheatsheet",
      { vi: string; en: string }
    > = {
      overview: { vi: "Tổng quan", en: "Overview" },
      study_guide: { vi: "Study Guide", en: "Study Guide" },
      glossary: { vi: "Thuật ngữ", en: "Glossary" },
      cheatsheet: { vi: "Cheat Sheet", en: "Cheat Sheet" },
    };

    const scopeLabel =
      parsed.scope === "book"
        ? `${parsed.locale === "vi" ? "Toàn bộ tài liệu" : "Whole Document"} · ${formatLabels[parsed.format][parsed.locale]}`
        : `Mục ${parsed.unitIndex} · ${formatLabels[parsed.format][parsed.locale]}`;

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
      if (cached) {
        return NextResponse.json({ summary: cached });
      }
      // Backward compatibility for legacy overview summaries
      if (parsed.format === "overview") {
        const legacy = db
          .select()
          .from(schema.summaries)
          .where(
            and(
              eq(schema.summaries.documentId, doc.id),
              eq(schema.summaries.scopeKey, baseScopeKey)
            )
          )
          .get();
        if (legacy) {
          return NextResponse.json({ summary: legacy });
        }
      }
    }

    const providerCfg = getActiveChatProvider();
    if (!providerCfg) {
      return NextResponse.json(
        { error: "No AI Provider configured. Please add one in Settings." },
        { status: 400 }
      );
    }

    const fastCfg = getActiveFastProvider();
    const model = createLanguageModelFromConfig(providerCfg);
    const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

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
        mapModel: fastModel,
        locale: parsed.locale,
      });
      contextText = whole.contextText;
    }

    const tocOutline = formatTocOutline(doc.tocJson, 22);
    const tocBlock = tocOutline ? `\nDOCUMENT OUTLINE:\n${tocOutline}\n` : "";
    const lang =
      parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const profilePrompt = buildLearnerProfilePrompt(
      getLearnerProfile(),
      parsed.locale
    );

    const formatInstructions: Record<
      "overview" | "study_guide" | "glossary" | "cheatsheet",
      string
    > = {
      overview:
        "Produce a crisp executive study overview with: Core Thesis / Big Picture, Key Pillars & Arguments, Important Definitions/Formulas (LaTeX $...$ supported), and Key Takeaways.",
      study_guide:
        "Produce a structured section-by-section Study Guide: Learning Objectives, Core Concepts per part, How concepts connect/contrast, Common Misconceptions, and 3 Self-Check Reflection Questions at the end.",
      glossary:
        "Produce a comprehensive Key Concepts & Glossary Markdown table + grouped explanations covering every crucial term, symbol, or framework mentioned in the excerpts, with a short intuitive example for each.",
      cheatsheet:
        "Produce an ultra-dense, high-yield Cheat Sheet for rapid revision: Rules of Thumb, Formulas/Patterns, Comparison Tables (When to use X vs Y), Step-by-Step Procedures, and Pitfalls to Avoid.",
    };

    const prompt = `Analyze the excerpts from "${doc.title}" and produce:
1. "summaryMarkdown" in ${lang}: ${formatInstructions[parsed.format]}
   - MANDATORY CITATIONS: Attach exact clickable citation tags [[unit:NUMBER|LABEL]] (e.g., [[unit:5|Trang 5]]) next to major points using ONLY unitIndex and unitLabel present in EXCERPTS.
   - Use clean Markdown headings, bullet lists, tables, and LaTeX math ($...$) where appropriate.
2. "mermaidCode": A clean, valid Mermaid "flowchart LR" concept map of the core ideas and relationships.
   - STRICT Mermaid rules: Wrap EVERY node label in double quotes like Root["Main Topic"] --> A["Branch 1"].
   - NEVER use double quotes, square brackets, curly braces, or HTML inside labels.
   - Keep node IDs short alphanumeric (Root, A1, B2) and labels concise (2–6 words), 8 to 15 nodes.

${profilePrompt}${tocBlock}

Return ONLY valid raw JSON (no markdown code fences around the JSON):
{
  "summaryMarkdown": "### ...",
  "mermaidCode": "flowchart LR\\n  Root[\\"Topic\\"] --> A[\\"Branch 1\\"]"
}

EXCERPTS:
${contextText}`;

    const { data: parsedOut } = await generateStructuredJson({
      model,
      repairModel: fastModel,
      prompt,
      schema: summaryOutSchema,
      expectedType: "object",
      temperature: 0.3,
      maxOutputTokens: 3200,
    });

    const mermaidCode = sanitizeMermaidDiagram(parsedOut.mermaidCode, doc.title);
    const now = Date.now();

    const existing = db
      .select()
      .from(schema.summaries)
      .where(
        and(
          eq(schema.summaries.documentId, doc.id),
          eq(schema.summaries.scopeKey, scopeKey)
        )
      )
      .get();

    if (existing) {
      db.update(schema.summaries)
        .set({
          scopeLabel,
          format: parsed.format,
          summaryMarkdown: parsedOut.summaryMarkdown,
          mermaidCode,
          updatedAt: now,
        })
        .where(eq(schema.summaries.id, existing.id))
        .run();
      return NextResponse.json({
        summary: {
          ...existing,
          scopeLabel,
          format: parsed.format,
          summaryMarkdown: parsedOut.summaryMarkdown,
          mermaidCode,
          updatedAt: now,
        },
      });
    }

    const record = {
      id: createId("sum"),
      documentId: doc.id,
      scopeKey,
      scopeLabel,
      format: parsed.format,
      summaryMarkdown: parsedOut.summaryMarkdown,
      mermaidCode,
      createdAt: now,
      updatedAt: now,
    };

    db.insert(schema.summaries).values(record).run();
    return NextResponse.json({ summary: record }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate summary";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
