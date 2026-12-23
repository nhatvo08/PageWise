import { and, desc, eq } from "drizzle-orm";
import { createNoteAiGenerator } from "./note-ai-generator";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { getChunksForUnit, hybridRetrieve, truncateByBudget } from "@/lib/ai/retrieval";
import { sanitizeMermaidDiagram } from "@/lib/ai/structured";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import { noteCardsSchema, type NoteAiInput } from "./schemas";
import {
  buildDraftFromUnitPrompt, buildExpandMermaidNodePrompt, buildGenerateNoteFlashcardsPrompt,
  buildRefineOrSummarizePrompt, buildSelectionAiPrompt, buildSimplifyMermaidPrompt,
} from "./prompts";
import { synthesizeHighlights } from "./synthesizeHighlights";
import { checkFeynman } from "./checkFeynman";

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

  const ai = createNoteAiGenerator(parsed, abortSignal);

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
    const markdown = await ai.text(prompt, 1600, 0.35);
    return {
      status: 200,
      body: {
        action: parsed.action,
        markdown,
      },
    };
  }

  if (parsed.action === "repair_mermaid") {
    const fixed = await ai.repairMermaid(parsed.title || docDisplayTitle);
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

    const diagram = await ai.text(prompt, 2200);

    const mermaidCode = sanitizeMermaidDiagram(
      diagram,
      parsed.title || docDisplayTitle
    );
    return {
      status: 200,
      body: { action: parsed.action, mermaidCode },
    };
  }

  if (parsed.action === "synthesize_highlights" && doc) {
    return await synthesizeHighlights({ doc, parsed, db, profilePrompt, ai });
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

    const markdown = await ai.text(prompt, 2048);

    return {
      status: 200,
      body: { action: "draft_from_unit", markdown },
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

    const markdown = await ai.text(prompt, 2048);

    return {
      status: 200,
      body: { action: parsed.action, markdown },
    };
  }

  if (parsed.action === "feynman_check") {
    return await checkFeynman({
      doc, parsed, db, docDisplayTitle, profilePrompt, noteText, ai,
    });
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

  const { data: generated } = await ai.structured(prompt, noteCardsSchema, 1600, "array");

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
