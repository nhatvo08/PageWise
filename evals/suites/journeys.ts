import { APICallError } from "ai";
import { getDb, resetDbForTests, schema } from "@/db";
import { createFlashcard, updateOrReviewFlashcard } from "@/features/flashcards/server";
import { compileHighlightsToNote } from "@/features/notes/server";
import { generateOfflineQuiz, gradeQuizAttempt } from "@/features/quiz/server";
import {
  createProvider, createProviderSchema, listAiRequestLogs, runAiTaskWithFallback, saveAppSettings,
} from "@/features/settings/server";
import { ingestDocument } from "@/lib/adapters";
import { searchChunksFts } from "@/lib/ai/retrieval";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { Evidence } from "../core/evidence";
import { isolated } from "../core/isolated";
import type { EvalSuite } from "../core";

export const journeySuite: EvalSuite = {
  id: "critical-journeys", pillar: "functional", minTier: "quick",
  name: "Critical study journeys", description: "Offline study, provider failures, cancellation, recovery and persistence.",
  async run() {
    const e = new Evidence(this);
    return isolated(async () => {
      const facts = ["Stack uses LIFO order.", "Queue uses FIFO order.", "Heap selects by priority.", "Tree stores hierarchical relations."];
      const doc = await ingestDocument({ fileName: "study.md", buffer: Buffer.from("# Study\n\n" + facts.join(" ")) });
      const documentId = doc.id;
      const [hit] = searchChunksFts(documentId, "Stack", 1);
      e.check("journey.source", hit?.unitIndex === 1 && hit.content.includes(facts[0]));
      const db = getDb();
      const now = Date.now();
      db.insert(schema.highlights).values(facts.map((selectedText, i) => ({
        id: "hl" + i, documentId, selectedText, createdAt: now, updatedAt: now,
      }))).run();
      const draft = compileHighlightsToNote({ documentId, groupBy: "semantic_role", locale: "en", saveNote: true });
      e.check("journey.offline", !!draft.note?.content.includes(facts[0]));
      const providers = ["primary", "backup"].map(name => createProvider(createProviderSchema.parse({
        providerType: "openai-compatible", name, baseUrl: "https://" + name + ".example.org/v1",
        model: "fixture", apiKey: "eval-sentinel-only", isDefaultChat: name === "primary",
      })));
      saveAppSettings({ aiMaxRetries: 0, aiFallbackChain: JSON.stringify([providers[1].id]) });
      const attempts: string[] = [];
      const context = { locale: "en" as const, documentId };
      const answer = await runAiTaskWithFallback("readerChat", context, async ({ config }) => {
        attempts.push(config.id);
        if (config.id === providers[0].id) throw new APICallError({
          message: "Busy", url: "https://primary.example.org", requestBodyValues: { key: "eval-sentinel-only" },
          statusCode: 503, isRetryable: true,
        });
        return { text: hit.content.split(".")[0], source: hit.unitIndex };
      });
      e.check("journey.fallback_citation", attempts.join() === providers.map(p => p.id).join() &&
        answer.text.includes("LIFO") && answer.source === 1);
      for (const reason of ["TimeoutError", "AbortError"]) {
        const controller = new AbortController();
        const result = await runAiTaskWithFallback("readerChat", { ...context, signal: controller.signal }, async ({ signal }) => {
          controller.abort(new DOMException("Interrupted", reason));
          signal.throwIfAborted();
        }).then(() => false, () => true);
        e.check("journey." + reason, result && db.select().from(schema.notes).get()?.content === draft.note?.content &&
          db.select().from(schema.notes).all().length === 1);
      }
      const logs = listAiRequestLogs({ task: "readerChat", limit: 10 });
      e.check("journey.diagnostic_privacy", logs.length > 0 && !JSON.stringify(logs).includes("eval-sentinel-only"));
      const cards = facts.map((fact, i) => createFlashcard({ documentId, unitIndex: 1, unitLabel: "Study",
        front: fact.split(" ")[0] + "?", back: fact, highlightId: "hl" + i, cardType: "qa" }));
      const quiz = generateOfflineQuiz({ documentId, scope: "book", sources: ["flashcards"],
        count: 4, quizType: "mcq", locale: "en" });
      await gradeQuizAttempt({ quizId: quiz.id, locale: "en",
        answers: Object.fromEntries(quiz.questions.map(q => [q.id, q.correctAnswer])) });
      updateOrReviewFlashcard(cards[0].id, { rating: "good" });
      const before = computeDocumentMastery(documentId);
      resetDbForTests();
      const after = computeDocumentMastery(documentId);
      e.check("journey.restart", before.totalQuizAttempts > 0 && before.overallScore !== null &&
        after.overallScore === before.overallScore && getDb().select().from(schema.flashcardReviews).all().length === 1 &&
        getDb().select().from(schema.notes).get()?.content === draft.note?.content);
      const rejected = await ingestDocument({ fileName: "bad.pdf", buffer: Buffer.alloc(0) }).then(() => false, () => true);
      e.check("journey.invalid_document", rejected && getDb().select().from(schema.documents).all().length === 1);
      e.target("journey.pass_rate", e.gates.filter(g => g.passed).length / e.gates.length, 1, "higher", "hard");
      return e.finish();
    });
  },
};
