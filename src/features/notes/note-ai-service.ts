import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { generateText } from "ai";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  formatTocOutline,
  getChunksForUnit,
  hybridRetrieve,
  truncateByBudget,
  type RetrievedChunk,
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
import { feynmanSchema, noteCardsSchema, type NoteAiInput } from "./schemas";
import {
  buildDraftFromUnitPrompt,
  buildExpandMermaidNodePrompt,
  buildFeynmanCheckPrompt,
  buildGenerateNoteFlashcardsPrompt,
  buildRefineOrSummarizePrompt,
  buildSelectionAiPrompt,
  buildSimplifyMermaidPrompt,
  buildSynthesizeHighlightsPrompt,
} from "./prompts";

export async function runNoteAiAction(
  parsed: NoteAiInput,
  abortSignal?: AbortSignal
): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const isMermaidAction =
    parsed.action === "expand_mermaid_node" ||
    parsed.action === "simplify_mermaid" ||
    parsed.action === "repair_mermaid";
  const isSelectionAction =
    parsed.action === "rewrite_selection" ||
    parsed.action === "explain_selection" ||
    parsed.action === "summarize_selection";

  if (isMermaidAction && !parsed.mermaidCode.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Thiếu mã Mermaid để AI xử lý."
        : "Mermaid diagram code is required."
    );
  }

  if (isSelectionAction && !parsed.selectedText.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy bôi đen một đoạn văn bản trước khi dùng AI cho đoạn chọn."
        : "Select a text passage before running a selection AI action."
    );
  }

  if (
    !isMermaidAction &&
    !isSelectionAction &&
    parsed.action !== "draft_from_unit" &&
    parsed.action !== "synthesize_highlights" &&
    !parsed.content.trim()
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy viết nội dung ghi chú trước khi chạy hành động này."
        : "Write some note content before running this action."
    );
  }

  const providerCfg = getActiveChatProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  const effectiveDocId = parsed.documentId || parsed.targetDocumentId || null;
  const doc = effectiveDocId
    ? db
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.id, effectiveDocId))
        .get() ?? null
    : null;

  if (
    (parsed.action === "synthesize_highlights" ||
      parsed.action === "draft_from_unit") &&
    !doc
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hành động này yêu cầu ghi chú được gắn với một tài liệu PageWise."
        : "This action requires the note to be linked to a PageWise document."
    );
  }

  const fastCfg = getActiveFastProvider();
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const noteText = truncateByBudget(
    `${parsed.title ? `# ${parsed.title}\n\n` : ""}${parsed.content}`.trim(),
    24_000
  );
  const docDisplayTitle =
    doc?.title ||
    (parsed.locale === "vi" ? "PageWise Vault" : "PageWise Vault");

  if (
    parsed.action === "rewrite_selection" ||
    parsed.action === "explain_selection" ||
    parsed.action === "summarize_selection"
  ) {
    const prompt = buildSelectionAiPrompt({
      action: parsed.action,
      locale: parsed.locale,
      docTitle: docDisplayTitle,
      profilePrompt,
      selectedText: truncateByBudget(parsed.selectedText.trim(), 8_000),
      noteContext: truncateByBudget(noteText, 3_000),
    });
    const result = await generateText({
      model,
      prompt,
      temperature: 0.35,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 1600),
      abortSignal: combineAbortSignals(abortSignal, 60_000),
    });
    return {
      status: 200,
      body: {
        action: parsed.action,
        markdown: result.text.trim(),
      },
    };
  }

  if (parsed.action === "repair_mermaid") {
    const fixed = await repairMermaidWithAi(
      repairModel,
      parsed.mermaidCode,
      parsed.errorMessage || "Syntax error",
      parsed.title || docDisplayTitle,
      abortSignal
    );
    return {
      status: 200,
      body: { action: "repair_mermaid", mermaidCode: fixed },
    };
  }

  if (
    parsed.action === "expand_mermaid_node" ||
    parsed.action === "simplify_mermaid"
  ) {
    let contextBlock = truncateByBudget(noteText, 4000);
    if (doc && parsed.action === "expand_mermaid_node") {
      try {
        const query = parsed.nodeLabel.trim() || parsed.title || doc.title;
        const chunks = await hybridRetrieve(doc.id, query, 3);
        if (chunks.length > 0) {
          const docSnippets = chunks
            .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content.slice(0, 700)}`)
            .join("\n\n");
          contextBlock = truncateByBudget(
            `${docSnippets}${contextBlock ? `\n\nNOTE:\n${contextBlock}` : ""}`,
            6500
          );
        }
      } catch {
        // non-fatal fallback to note text
      }
    }

    const prompt =
      parsed.action === "expand_mermaid_node"
        ? buildExpandMermaidNodePrompt({
            locale: parsed.locale,
            docTitle: parsed.title || docDisplayTitle,
            nodeLabel: parsed.nodeLabel.trim() || parsed.title || "Main Topic",
            mermaidCode: parsed.mermaidCode,
            contextBlock,
            profilePrompt,
          })
        : buildSimplifyMermaidPrompt({
            locale: parsed.locale,
            docTitle: parsed.title || docDisplayTitle,
            mermaidCode: parsed.mermaidCode,
            profilePrompt,
          });

    const result = await generateText({
      model,
      prompt,
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2200),
      abortSignal: combineAbortSignals(abortSignal, 60_000),
    });

    const mermaidCode = sanitizeMermaidDiagram(
      result.text,
      parsed.title || docDisplayTitle
    );
    return {
      status: 200,
      body: { action: parsed.action, mermaidCode },
    };
  }

  if (parsed.action === "synthesize_highlights" && doc) {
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

  if (parsed.action === "draft_from_unit" && doc) {
    const targetUnit = parsed.unitIndex ?? 1;
    let chunks = getChunksForUnit(doc.id, targetUnit);
    if (chunks.length === 0) {
      chunks = await hybridRetrieve(doc.id, doc.title, 4);
    }
    const unitHighlights = db
      .select()
      .from(schema.highlights)
      .where(
        and(
          eq(schema.highlights.documentId, doc.id),
          eq(schema.highlights.unitIndex, targetUnit)
        )
      )
      .orderBy(desc(schema.highlights.updatedAt))
      .all()
      .slice(0, 10);

    const sourceBlock = chunks
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 10000);

    const hlBlock =
      unitHighlights.length > 0
        ? `\nHIGHLIGHTS CỦA NGƯỜI HỌC TẠI MỤC NÀY:\n${unitHighlights
            .map(
              (h) =>
                `- "${h.selectedText.slice(0, 220)}"${h.note ? ` (Ghi chú: ${h.note})` : ""}`
            )
            .join("\n")}`
        : "";

    const prompt = buildDraftFromUnitPrompt({
      locale: parsed.locale,
      docTitle: doc.title,
      unitDisplay:
        parsed.unitLabel ||
        (parsed.locale === "vi" ? `Mục ${targetUnit}` : `Section ${targetUnit}`),
      profilePrompt,
      sourceBlock,
      hlBlock,
    });

    const result = await generateText({
      model,
      prompt,
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2048),
      abortSignal: combineAbortSignals(abortSignal, 60_000),
    });

    return {
      status: 200,
      body: { action: "draft_from_unit", markdown: result.text.trim() },
    };
  }

  if (parsed.action === "refine" || parsed.action === "summarize") {
    const prompt = buildRefineOrSummarizePrompt({
      action: parsed.action,
      locale: parsed.locale,
      docTitle: docDisplayTitle,
      profilePrompt,
      noteText,
    });

    const result = await generateText({
      model,
      prompt,
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2048),
      abortSignal: combineAbortSignals(abortSignal, 60_000),
    });

    return {
      status: 200,
      body: { action: parsed.action, markdown: result.text.trim() },
    };
  }

  if (parsed.action === "feynman_check") {
    let contextBlock = "";
    let firstUnitIndex: number | null = null;
    let firstUnitLabel = "";

    if (doc) {
      const chunkMap = new Map<number, RetrievedChunk>();
      if (parsed.unitIndex) {
        for (const c of getChunksForUnit(doc.id, parsed.unitIndex).slice(0, 4)) {
          chunkMap.set(c.id, c);
        }
      }
      const queryText = `${parsed.title} ${parsed.content.slice(0, 400)}`.trim();
      const retrieved = await hybridRetrieve(doc.id, queryText, 5, {
        expandNeighbors: true,
        maxWithNeighbors: 7,
      });
      for (const c of retrieved) {
        if (!chunkMap.has(c.id)) {
          chunkMap.set(c.id, c);
        }
      }
      const contextChunks = Array.from(chunkMap.values()).slice(0, 7);
      firstUnitIndex = contextChunks[0]?.unitIndex ?? null;
      firstUnitLabel = contextChunks[0]?.unitLabel ?? "";
      contextBlock = contextChunks
        .map(
          (c) =>
            `--- [${c.unitLabel}] (unitIndex=${c.unitIndex}${c.heading ? `, heading="${c.heading}"` : ""}) ---\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 11000);
    } else if (parsed.noteId) {
      // Gather linked [[wikilink]] notes as reference context for standalone Vault notes
      const outgoing = db
        .select({ targetNoteId: schema.noteLinks.targetNoteId })
        .from(schema.noteLinks)
        .where(eq(schema.noteLinks.sourceNoteId, parsed.noteId))
        .all();
      const linkedIds = Array.from(
        new Set(
          outgoing
            .map((l) => l.targetNoteId)
            .filter((x): x is string => Boolean(x) && x !== parsed.noteId)
        )
      ).slice(0, 5);
      if (linkedIds.length > 0) {
        const linkedNotes = db
          .select({
            title: schema.notes.title,
            content: schema.notes.content,
          })
          .from(schema.notes)
          .where(inArray(schema.notes.id, linkedIds))
          .all();
        contextBlock = linkedNotes
          .map((n) => `--- [Linked Note: ${n.title || "Untitled"}] ---\n${n.content.slice(0, 2000)}`)
          .join("\n\n")
          .slice(0, 10000);
      }
    }

    if (!contextBlock) {
      contextBlock =
        parsed.locale === "vi"
          ? "(Ghi chú độc lập trong Vault — hãy đánh giá tính chính xác học thuật, logic mạch lạc, chỗ còn mơ hồ và gợi ý câu hỏi đào sâu dựa trên nội dung người học viết.)"
          : "(Standalone Vault note — evaluate conceptual accuracy, logical clarity, vague areas, and probing follow-up questions based on the learner's explanation.)";
    }

    const prompt = buildFeynmanCheckPrompt({
      locale: parsed.locale,
      docTitle: docDisplayTitle,
      profilePrompt,
      contextBlock,
      noteText,
    });

    const { data: parsedEval } = await generateStructuredJson({
      model,
      repairModel,
      prompt,
      schema: feynmanSchema,
      expectedType: "object",
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2048),
      abortSignal,
    });

    const finalScore = Math.round(parsedEval.score);

    if (doc) {
      db.insert(schema.feynmanChecks)
        .values({
          id: createId("feyn"),
          documentId: doc.id,
          noteId: parsed.noteId || null,
          unitIndex: parsed.unitIndex ?? firstUnitIndex ?? null,
          unitLabel:
            parsed.unitLabel ||
            firstUnitLabel ||
            (parsed.unitIndex
              ? parsed.locale === "vi"
                ? `Mục ${parsed.unitIndex}`
                : `Section ${parsed.unitIndex}`
              : ""),
          score: finalScore,
          verdict: parsedEval.verdict,
          feedbackMarkdown: parsedEval.feedbackMarkdown.trim(),
          createdAt: Date.now(),
        })
        .run();
    }

    return {
      status: 200,
      body: {
        action: "feynman_check",
        score: finalScore,
        verdict: parsedEval.verdict,
        markdown: parsedEval.feedbackMarkdown.trim(),
      },
    };
  }

  // action === "generate_flashcards"
  if (!doc) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy gắn ghi chú này với một tài liệu trong Properties trước khi tạo Flashcards."
        : "Please attach this note to a document in Properties before generating flashcards."
    );
  }

  const prompt = buildGenerateNoteFlashcardsPrompt({
    locale: parsed.locale,
    count: parsed.count,
    profilePrompt,
    noteText,
  });

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    prompt,
    schema: noteCardsSchema,
    expectedType: "array",
    temperature: 0.3,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 1600),
    abortSignal,
  });

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const unitIndex = parsed.unitIndex ?? 1;
  const unitLabel =
    parsed.unitLabel ||
    (parsed.unitIndex
      ? parsed.locale === "vi"
        ? `Mục ${parsed.unitIndex}`
        : `Section ${parsed.unitIndex}`
      : parsed.locale === "vi"
        ? "Ghi chú Vault"
        : "Vault Note");

  const inserted = [];
  const seenFronts = new Set<string>();
  for (const item of generated.slice(0, parsed.count)) {
    const front = item.front.trim();
    const back = item.back.trim();
    if (!front || !back) continue;
    const normFront = front.toLowerCase();
    if (seenFronts.has(normFront)) continue;
    seenFronts.add(normFront);

    const cardType =
      item.cardType === "cloze" || hasClozeSyntax(front) ? "cloze" : "qa";
    const record = {
      id: createId("card"),
      documentId: doc.id,
      highlightId: null,
      front,
      back,
      cardType,
      unitIndex,
      unitLabel,
      ...initialFsrs,
      createdAt: now,
    };
    db.insert(schema.flashcards).values(record).run();
    inserted.push(record);
  }

  return {
    status: 201,
    body: { action: "generate_flashcards", flashcards: inserted },
  };
}
