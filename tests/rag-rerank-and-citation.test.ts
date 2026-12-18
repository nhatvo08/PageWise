import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  extractBestMatchingSnippet,
  lexicalRerankFallback,
  rerankChunks,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import { evaluateRagCases } from "./evals/rag-eval";

const rerankState = vi.hoisted(() => ({
  enabled: false,
  reply: "[2,1]",
}));

vi.mock("@/lib/ai/provider-factory", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/ai/provider-factory")>();
  const { MockLanguageModelV3 } = await import("ai/test");
  const model = new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: "text", text: rerankState.reply }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 5, text: 5, reasoning: 0 },
      },
      warnings: [],
    }),
  });
  return {
    ...actual,
    getActiveFastProvider: () =>
      rerankState.enabled
        ? {
            id: "provider_rerank",
            name: "Mock Reranker",
            providerType: "openai-compatible",
            baseUrl: "https://example.com/v1",
            apiKey: "sk-test",
            model: "gpt-4o-mini",
            embeddingModel: "",
            temperature: 0,
            maxTokens: 1000,
            isDefaultChat: 0,
            isDefaultFast: 1,
            isDefaultEmbedding: 0,
          }
        : null,
    createLanguageModelFromConfig: () => model,
  };
});

function toVecBuf(values: number[]): Buffer {
  const f32 = new Float32Array(values);
  return Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
}

describe("RAG reranker, citation snippet extraction, and eval harness", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-rag-eval-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    rerankState.enabled = false;
    rerankState.reply = "[2,1]";
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("extracts the exact highest-overlap sentence for passage highlighting", () => {
    const chunkText =
      "Introduction to modern databases covers storage engines and indexing. " +
      "Write-Ahead Logging (WAL) allows concurrent readers while a single writer appends pages sequentially. " +
      "Finally, vacuuming reclaims unused disk space after large deletions.";

    const snippet = extractBestMatchingSnippet(
      chunkText,
      "How does WAL support concurrent readers?",
      160
    );

    expect(snippet).toContain("Write-Ahead Logging (WAL)");
    expect(snippet).toContain("concurrent readers");
    expect(chunkText.includes(snippet)).toBe(true);
  });

  it("falls back cleanly to lexical reranking when no fast LLM provider is configured", async () => {
    const candidates: RetrievedChunk[] = [
      {
        id: 1,
        unitIndex: 1,
        unitLabel: "Page 1",
        heading: "Intro",
        content: "General overview of machine learning workflows and datasets.",
        score: 0.72,
        source: "fts",
      },
      {
        id: 2,
        unitIndex: 4,
        unitLabel: "Page 4",
        heading: "FSRS Algorithm",
        content:
          "FSRS calculates stability and difficulty after every flashcard review using a power-law forgetting curve.",
        score: 0.71,
        source: "fts",
      },
      {
        id: 3,
        unitIndex: 7,
        unitLabel: "Page 7",
        heading: "Summary",
        content: "Concluding remarks and references for further reading.",
        score: 0.5,
        source: "fts",
      },
    ];

    const lexical = lexicalRerankFallback(
      "FSRS stability forgetting curve",
      candidates,
      2
    );
    expect(lexical[0].id).toBe(2);
    expect(lexical[0].anchorSnippet).toContain("FSRS");

    const reranked = await rerankChunks({
      query: "FSRS stability forgetting curve",
      chunks: candidates,
      limit: 2,
    });
    expect(reranked).toHaveLength(2);
    expect(reranked[0].id).toBe(2);
  });

  it("uses the listwise LLM reranker when a fast provider is configured", async () => {
    const candidates: RetrievedChunk[] = [
      {
        id: 1,
        unitIndex: 1,
        unitLabel: "Page 1",
        heading: "Intro",
        content: "General overview of machine learning workflows.",
        score: 0.72,
        source: "fts",
      },
      {
        id: 2,
        unitIndex: 2,
        unitLabel: "Page 2",
        heading: "FSRS",
        content: "FSRS stability and difficulty scheduling.",
        score: 0.71,
        source: "fts",
      },
      {
        id: 3,
        unitIndex: 3,
        unitLabel: "Page 3",
        heading: "Forgetting",
        content: "Forgetting curve and retrieval practice.",
        score: 0.5,
        source: "fts",
      },
    ];

    rerankState.enabled = true;
    rerankState.reply = "[3,1,2]";
    const reranked = await rerankChunks({
      query: "forgetting curve retrieval",
      chunks: candidates,
      limit: 2,
    });
    expect(reranked.map((c) => c.id)).toEqual([3, 1]);
  });

  it("passes deterministic RAG evaluation benchmark (Recall@5, MRR, Citation Anchor Hit Rate)", async () => {
    const handbook = `# Distributed Systems Notes

## Section 1: Raft Consensus
Raft decomposes consensus into leader election, log replication, and safety guarantees across replicated state machines.

## Section 2: CAP Theorem
During a network partition, a distributed data store must choose between strong consistency and continuous availability.

## Section 3: Consistent Hashing
Consistent hashing maps both servers and keys onto a circular ring so adding or removing a node only remaps a small fraction of keys.`;

    const doc = await ingestDocument({
      buffer: Buffer.from(handbook, "utf8"),
      fileName: "distributed_systems.md",
    });

    const db = getDb();
    const chunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, doc.id))
      .all();

    const raftUnit = chunks.find((c) => c.content.includes("Raft decomposes"))?.unitIndex;
    const capUnit = chunks.find((c) => c.content.includes("network partition"))?.unitIndex;
    const hashUnit = chunks.find((c) => c.content.includes("circular ring"))?.unitIndex;

    expect(raftUnit).toBeDefined();
    expect(capUnit).toBeDefined();
    expect(hashUnit).toBeDefined();
    expect(new Set([raftUnit, capUnit, hashUnit]).size).toBe(3);

    // Seed deterministic embeddings so the vector + RRF branch runs too (either
    // through sqlite-vec or the JS BLOB fallback).
    for (const chunk of chunks) {
      const vec = chunk.content.includes("Raft")
        ? [0.98, 0.05, 0]
        : chunk.content.includes("network partition")
          ? [0.05, 0.98, 0]
          : chunk.content.includes("circular ring")
            ? [0, 0.05, 0.98]
            : null;
      if (!vec) continue;
      db.update(schema.documentChunks)
        .set({
          embedding: toVecBuf(vec),
          embeddingModel: "eval-embed",
          embeddingDim: 3,
          embeddingStale: 0,
        })
        .where(eq(schema.documentChunks.id, chunk.id))
        .run();
    }

    const summary = evaluateRagCases([
      {
        id: "raft",
        documentId: doc.id,
        query: "Raft leader election log replication",
        expectedUnitIndexes: [raftUnit!],
        expectedSubstring: "leader election",
        queryVec: new Float32Array([0.98, 0.05, 0]),
      },
      {
        id: "cap",
        documentId: doc.id,
        query: "network partition consistency availability CAP",
        expectedUnitIndexes: [capUnit!],
        expectedSubstring: "network partition",
        queryVec: new Float32Array([0.05, 0.98, 0]),
      },
      {
        id: "hashing",
        documentId: doc.id,
        query: "circular ring consistent hashing node",
        expectedUnitIndexes: [hashUnit!],
        expectedSubstring: "circular ring",
        queryVec: new Float32Array([0, 0.05, 0.98]),
      },
    ]);

    expect(summary.totalCases).toBe(3);
    expect(summary.recallAt5).toBe(1);
    expect(summary.mrr).toBeGreaterThanOrEqual(0.8);
    expect(summary.citationAnchorHitRate).toBe(1);
  });
});
