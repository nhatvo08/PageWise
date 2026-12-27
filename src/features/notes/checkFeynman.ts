import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { getChunksForUnit, hybridRetrieve, type RetrievedChunk } from "@/lib/ai/retrieval";
import {
  recordLearningEvidence,
  recordMisconception,
  resolveOrSeedUnitConcept,
} from "@/features/concepts/server";
import { feynmanSchema, type NoteAiInput } from "./schemas";
import { buildFeynmanCheckPrompt } from "./prompts";
import type { NoteAiGenerator } from "./note-ai-generator";

interface CheckFeynmanArgs {
  doc: typeof schema.documents.$inferSelect | null;
  parsed: NoteAiInput;
  db: ReturnType<typeof getDb>;
  docDisplayTitle: string;
  profilePrompt: string;
  noteText: string;
  ai: NoteAiGenerator;
}

export async function checkFeynman({
  doc, parsed, db, docDisplayTitle, profilePrompt, noteText, ai,
}: CheckFeynmanArgs) {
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

  const { data: parsedEval } = await ai.structured(prompt, feynmanSchema, 2048, "object");

  const finalScore = Math.round(parsedEval.score);

  if (doc) {
    const feynmanId = createId("feyn");
    const targetUnit = parsed.unitIndex ?? firstUnitIndex ?? null;
    const conceptId = resolveOrSeedUnitConcept(doc.id, targetUnit);

    db.insert(schema.feynmanChecks)
      .values({
        id: feynmanId,
        documentId: doc.id,
        noteId: parsed.noteId || null,
        conceptId,
        unitIndex: targetUnit,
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

    try {
      recordLearningEvidence({
        conceptId,
        documentId: doc.id,
        eventType: "feynman",
        assisted: false,
        outcomeScore: Math.max(0, Math.min(1, finalScore / 100)),
        metadata: { feynmanId, noteId: parsed.noteId ?? null },
      });
      if (finalScore < 68 && conceptId) {
        recordMisconception({
          conceptId,
          documentId: doc.id,
          patternSummary: (
            parsedEval.verdict ||
            parsed.title ||
            "Feynman explanation gap"
          ).slice(0, 240),
          learnerBelief: noteText.slice(0, 400),
          correctModel: parsedEval.feedbackMarkdown.trim().slice(0, 500),
          sourceType: "feynman",
          sourceRefId: feynmanId,
          severity: finalScore < 45 ? "high" : "medium",
        });
      }
    } catch {
      // Non-fatal: never block Feynman response
    }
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
