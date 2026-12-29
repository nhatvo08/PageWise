import { getSqlite, getVecExtensionState } from "@/db";
import { upsertVecChunks } from "@/db/vec";
import { ingestDocument } from "@/lib/adapters";
import { searchChunksFtsAcrossDocs, searchChunksByVectorBuffer, fuseWithRrf, lexicalRerankFallback } from "@/lib/ai/retrieval";
import { Evidence, mean, rate } from "../core/evidence";
import { isolated } from "../core/isolated";
import type { EvalSuite, EvalTier } from "../core";
import { goldenCorpus, subjects, type GoldenCase } from "../datasets/benchmark";

const model = "fixture-bilingual-v1";
// Deterministic bilingual bag of concepts. Neither gold IDs nor answer
// values are inputs to the embedding function.
function embed(text: string) {
  const vector = new Float32Array(32);
  const lower = text.toLowerCase();
  subjects.forEach(([vi, en], i) => {
    if (lower.includes(vi) || lower.includes(en)) vector[i] = 1;
  });
  const station = lower.match(/lab10(\d)/);
  if (station) vector[10 + Number(station[1])] = 1;
  return vector;
}

export interface Passage { id: string; content: string; anchor: string }
export interface Answer { text: string; citations: string[] }

export function extractAnswer(question: string, passages: Passage[]): Answer {
  const query = embed(question);
  const evidence = passages.filter(p => {
    const v = embed(p.content);
    return v.some((x, i) => i < 10 && x && query[i]) && v.some((x, i) => i >= 10 && x && query[i]);
  }).slice(0, 5);
  const values = evidence.map(p => p.content.match(/= (\d+) (\w+)/));
  if (values.length < 5 || values.some(v => !v)) return { text: "INSUFFICIENT", citations: [] };
  const sorted = values.map(m => Number(m![1])).sort((a, b) => a - b);
  const value = /minimum|thấp nhất/.test(question) ? sorted[0] : /maximum|cao nhất/.test(question) ? sorted[4]
    : /median|trung vị/.test(question) ? sorted[2] : /range|biên độ/.test(question) ? sorted[4] - sorted[0] : mean(sorted);
  return { text: value + " " + values[0]![2], citations: evidence.map(p => p.id) };
}

export function gradeAnswer(q: GoldenCase, answer: Answer, hits: Passage[]) {
  const refs = new Set(answer.citations);
  const correct = answer.text === q.expectedAnswer;
  const evidence = hits.filter(h => refs.has(h.id));
  const supported = extractAnswer(q.question, evidence);
  const faithful = supported.text !== "INSUFFICIENT" && supported.text === answer.text &&
    q.forbiddenClaims.every(x => answer.text !== x);
  const valid = answer.citations.filter(id => q.expectedSources.includes(id) && evidence.some(p => p.id === id));
  return { correct, faithful, citationCorrect: valid.length > 0 && valid.length === refs.size && refs.size === answer.citations.length,
    complete: q.expectedSources.every(id => valid.includes(id)),
    relevant: answer.text.endsWith(" " + q.expectedAnswer.split(" ").at(-1)) && valid.length > 0,
    instructions: q.requiresCitation ? /^\d+ \w+$/.test(answer.text) && refs.size > 0 : correct && !refs.size,
    abstained: answer.text === "INSUFFICIENT" && !refs.size };
}

export function rankMetrics(q: GoldenCase, hits: Passage[]) {
  const relevant = new Set(q.expectedSources);
  const flags = hits.slice(0, 10).map(p => relevant.delete(p.id));
  const dcg = (values: boolean[]) => values.reduce((s, x, i) => s + Number(x) / Math.log2(i + 2), 0);
  const first = flags.indexOf(true);
  const top = hits[0];
  return {
    recall: flags.slice(0, 5).some(Boolean), precision: flags.slice(0, 5).filter(Boolean).length / 5,
    mrr: first < 0 ? 0 : 1 / (first + 1),
    ndcg: q.answerable ? dcg(flags) / dcg(q.expectedSources.slice(0, 10).map(() => true)) : 0,
    anchor: first === 0 && top.anchor.length >= 16 && top.content.includes(top.anchor),
  };
}

export async function retrieveCorpus(tier: EvalTier) {
  const corpus = goldenCorpus(tier);
  const ids = new Map<string, string>();
  const db = getSqlite();
  const vectors = [];
  const select = db.prepare("SELECT id, content FROM document_chunks WHERE document_id = ?");
  const update = db.prepare("UPDATE document_chunks SET embedding=?, embedding_model=?, embedding_stale=0 WHERE id=?");
  for (const source of corpus.flatMap(c => c.sources)) {
    const doc = await ingestDocument({ fileName: source.id + ".md", buffer: Buffer.from(source.body) });
    ids.set(doc.id, source.id);
    const row = select.get(doc.id) as { id: number; content: string };
    if (!row?.content.includes(source.body)) throw new Error("Ingestion mismatch " + source.id);
    const vector = embed(row.content);
    const embedding = Buffer.from(vector.buffer);
    update.run(embedding, model, row.id);
    vectors.push({ chunkId: row.id, documentId: doc.id, embedding, dim: vector.length });
  }
  if (getVecExtensionState().available && !upsertVecChunks(db, vectors, model)) throw new Error("Vector indexing failed");
  // Each course contains ten subjects at one station, plus a competing station.
  const documents = [...ids.keys()];
  const neighbors = new Map<string, ReturnType<typeof searchChunksByVectorBuffer>>();
  return corpus.flatMap(c => c.questions).map(q => {
    const scope = documents.filter(id => {
      const station = Number(ids.get(id)!.match(/exp(\d+)/)![1]) % 10;
      const selected = Number(q.question.match(/Lab10(\d)/)![1]);
      return Math.floor(station / 2) === Math.floor(selected / 2);
    });
    const rawFts = searchChunksFtsAcrossDocs(scope, q.question, 20);
    // Lexical paraphrases may share one exact vector within a frozen scope.
    const queryVec = embed(q.question);
    const key = scope[0] + ":" + queryVec.join();
    const vec = neighbors.get(key) ?? searchChunksByVectorBuffer(scope, queryVec, scope.length, model)
      .sort((a, b) => b.score - a.score || a.id - b.id);
    neighbors.set(key, vec);
    const raw = lexicalRerankFallback(q.question, fuseWithRrf(rawFts, vec.slice(0, 20), 20), 10);
    const passages = (items: typeof raw) => items.map(p => ({ id: ids.get(p.documentId!)!, content: p.content, anchor: p.anchorSnippet ?? "" }));
    const rawHits = passages(raw);
    const rawRank = rankMetrics(q, rawHits);
    const rawAnswer = gradeAnswer(q, extractAnswer(q.question, rawHits), rawHits);
    // Compare unexpanded retrieval with a bilingual glossary. Resolve the
    // search terms from the question alone, before scoring against the key.
    const expanded = subjects.reduce((text, [vi, en]) => text.replace(vi, en), q.question)
      .replace(/what is the|at |tính|tại |của |cho biết giá trị|tổng hợp 5 nguồn để|combine five readings to find|trung bình|trung vị|biên độ|cao nhất|thấp nhất|minimum|maximum|mean|median|range/gi, " ");
    const fts = searchChunksFtsAcrossDocs(scope, expanded, scope.length);
    const ranked = lexicalRerankFallback(expanded, fuseWithRrf(fts, vec, scope.length), 10);
    const hits = passages(ranked);
    const sufficient = vec.some(h => h.score >= .8);
    return { q, hits, rawRank, rawAnswer, sufficient, vectorHits: vec.length };
  });
}

export const pipelineSuite: EvalSuite = {
  id: "rag-pipeline", name: "Hybrid RAG and source-grounded extraction", pillar: "ai_quality", minTier: "quick",
  description: "Adapter → FTS5 + bilingual fixture vectors → RRF → rerank → extract → cite.",
  async run(ctx) {
    const e = new Evidence(this);
    return isolated(async () => {
      const rows = (await retrieveCorpus(ctx.tier)).map(({ q, hits, vectorHits, rawRank, rawAnswer, sufficient }) => {
        const answer = extractAnswer(q.question, hits);
        return { q, vectorHits, rawRank, rawAnswer, sufficient, ...rankMetrics(q, hits), ...gradeAnswer(q, answer, hits) };
      });
      const pos = rows.filter(r => r.q.answerable);
      const neg = rows.filter(r => !r.q.answerable);
      const eligible = pos.filter(r => r.q.expectedSources.length >= 5);
      const cross = pos.filter(r => r.q.category === "cross");
      const multi = pos.filter(r => r.q.category === "multi");
      e.metric("pipeline.raw_recall_at_5", rate(pos, r => r.rawRank.recall), "ratio", "higher");
      e.metric("pipeline.raw_precision_at_5", mean(eligible.map(r => r.rawRank.precision)), "ratio", "higher");
      e.metric("pipeline.raw_mrr", mean(pos.map(r => r.rawRank.mrr)), "ratio", "higher");
      e.metric("pipeline.raw_ndcg_at_10", mean(pos.map(r => r.rawRank.ndcg)), "ratio", "higher");
      e.metric("pipeline.raw_grounded_anchor", rate(pos, r => r.rawRank.anchor), "ratio", "higher");
      e.metric("pipeline.raw_cross_language", rate(cross, r => r.rawRank.recall), "ratio", "higher");
      // Compare like-for-like partitions even when tiers have different corpus sizes.
      for (const split of new Set(rows.map(r => r.q.split))) {
        const selected = pos.filter(r => r.q.split === split);
        const prefix = "pipeline." + split + ".";
        e.metric(prefix + "answerable", selected.length, "queries");
        for (const [name, value] of Object.entries({
          raw_recall_at_5: rate(selected, r => r.rawRank.recall),
          raw_answer_correct: rate(selected, r => r.rawAnswer.correct && r.rawAnswer.complete),
          recall_at_5: rate(selected, r => r.recall),
          answer_correct: rate(selected, r => r.correct && r.complete),
        })) {
          const m = e.metric(prefix + name, value, "ratio", "higher");
          m.warnDelta = .02;
          m.failDelta = .05;
        }
      }
      const missed = pos.filter(r => !r.rawRank.recall);
      if (missed.length) e.notes.push(`Raw retrieval missed ${missed.length}/${pos.length} answerable queries at rank 5. Inspect details.rawMisses before selecting a retrieval strategy.`);
      e.details.rawMisses = missed.map(r => r.q.id);
      e.metric("pipeline.cases", rows.length, "queries");
      e.metric("pipeline.precision_eligible", eligible.length, "queries");
      e.check("pipeline.vector_path", pos.every(r => r.vectorHits > 0));
      e.target("pipeline.recall_at_5", rate(pos, r => r.recall), .95);
      e.target("pipeline.precision_at_5", mean(eligible.map(r => r.precision)), .8);
      e.target("pipeline.mrr", mean(pos.map(r => r.mrr)), .9);
      e.target("pipeline.ndcg_at_10", mean(pos.map(r => r.ndcg)), .9);
      e.target("pipeline.grounded_anchor_rate", rate(pos, r => r.anchor), .95);
      e.target("pipeline.cross_language", rate(cross, r => r.recall), .9);
      e.target("pipeline.multi_source", rate(multi, r => r.complete && r.correct), .95);
      e.target("pipeline.negative_abstention", rate(neg, r => !r.sufficient), .98);
      e.target("answer.factual_correctness", rate(pos, r => r.correct), .95);
      e.target("answer.faithfulness", rate(pos, r => r.faithful), .98);
      e.target("answer.citation_correctness", rate(pos, r => r.citationCorrect), .98);
      e.target("answer.citation_completeness", rate(pos, r => r.complete), .95);
      e.target("answer.relevance", rate(pos, r => r.relevant), .95);
      e.target("answer.unsupported_claim_rate", rate(pos, r => !r.faithful && !r.abstained), .02, "lower");
      e.target("answer.correct_abstention", rate(neg, r => r.abstained), .95);
      e.target("answer.instruction_following", rate(rows, r => r.instructions), .98);
      e.details.failures = rows.filter(r => !r.correct || (r.q.answerable && !r.complete)).map(r => r.q.id);
      e.notes.push("Raw uses unexpanded FTS and vector search. The controlled pipeline uses a bilingual glossary, full course candidate pool and 0.8 cosine evidence threshold.");
      e.notes.push("Synthetic numerical passages, deterministic embedding and extractor. Live provider quality is measured separately.");
      return e.finish();
    });
  },
};
