import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  bufferToFloat32Array,
  cosineSimilarity,
  fuseWithRrf,
  getChunksMatchingSelection,
  getDocumentEmbeddingStats,
  hybridRetrieve,
  markDocumentEmbeddingsStale,
  searchChunksFts,
  truncateByBudget,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import {
  extractJsonPayload,
  sanitizeMermaidDiagram,
} from "@/lib/ai/structured";
import {
  clampTemperature,
  getProviderById,
  isReasoningModel,
  normalizeProviderBaseUrl,
} from "@/lib/ai/provider-factory";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";
import { updateDocumentToc } from "@/features/toc/server";

describe("Phase 1 — Structured AI, Mermaid, Provider & Security Hardening", () => {
  it("strips <think> blocks, preserves inner Markdown fences, and recovers LaTeX backslashes in JSON", () => {
    const raw = `<think>Let me carefully formulate the response.</think>
\`\`\`json
{
  "summaryMarkdown": "### Example\\n\`\`\`python\\nprint('hi')\\n\`\`\`\\nFormula: $\\frac{a}{b} + \\theta$, and list [1, 2, ] inside prose",
  "score": 92,
}
\`\`\``;

    const extracted = extractJsonPayload(raw, "object");
    expect(extracted).toBeTruthy();
    const parsed = JSON.parse(extracted!);
    expect(parsed.score).toBe(92);
    expect(parsed.summaryMarkdown).toContain("```python");
    expect(parsed.summaryMarkdown).toContain("\\frac{a}{b}");
    expect(parsed.summaryMarkdown).toContain("[1, 2, ]");
  });

  it("recovers raw unescaped LaTeX backslashes inside JSON strings", () => {
    const brokenLatexJson = `{"front": "State Bayes theorem", "back": "Use $\\frac{P(B|A)P(A)}{P(B)}$ and $\\sigma^2$ with $\\theta$."}`;
    const singleBackslash = brokenLatexJson
      .replace(/\\\\frac/g, "\\frac")
      .replace(/\\\\sigma/g, "\\sigma")
      .replace(/\\\\theta/g, "\\theta");

    const extracted = extractJsonPayload(singleBackslash, "object");
    expect(extracted).toBeTruthy();
    const parsed = JSON.parse(extracted!);
    expect(parsed.back).toContain("\\frac");
    expect(parsed.back).toContain("\\sigma");
    expect(parsed.back).toContain("\\theta");
  });

  it("sanitizes Mermaid diagrams with leading %%{init}%% directives, unquoted parens, and reserved 'end' node", () => {
    const raw = `%%{init: {'theme': 'base'}}%%
flowchart LR
  A[Input (Raw)] --> B["Step "2" [Check]"]
  B --> end["Done"]`;

    const clean = sanitizeMermaidDiagram(raw, "Fallback");
    expect(clean).toContain("%%{init:");
    expect(clean).toContain('A["Input (Raw)"]');
    expect(clean).toContain(`B["Step '2' (Check)"]`);
    expect(clean).toContain('EndNode["Done"]');
    expect(clean).not.toMatch(/\bend\[/);
  });

  it("normalizes provider baseUrls, clamps Anthropic temperature, and detects reasoning models", () => {
    expect(
      normalizeProviderBaseUrl("https://api.example.com/v1/chat/completions/")
    ).toBe("https://api.example.com/v1");
    expect(clampTemperature("anthropic", 1.8)).toBe(1);
    expect(clampTemperature("openai", 1.5)).toBe(1.5);
    expect(isReasoningModel("gemini-2.5-pro")).toBe(true);
    expect(isReasoningModel("o3-mini")).toBe(true);
    expect(isReasoningModel("deepseek-r1:14b")).toBe(true);
    expect(isReasoningModel("gpt-4o-mini")).toBe(false);
  });

  it("blocks localhost, private LAN, cloud metadata, and non-HTTP URLs in SSRF guard", () => {
    const blocked = [
      "http://localhost:3000/secret",
      "http://127.0.0.1/admin",
      "http://169.254.169.254/latest/meta-data/",
      "http://192.168.1.10/internal",
      "http://10.0.0.1/",
      "http://[::1]/",
      "file:///etc/passwd",
    ];
    for (const u of blocked) {
      expect(() => validateExternalUrlSyntax(u)).toThrow();
    }
    expect(validateExternalUrlSyntax("https://example.com/article").hostname).toBe(
      "example.com"
    );
  });
});

describe("Phase 1 — Vector Alignment, RRF Fusion, Vietnamese FTS5 & Provenance", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p1-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("decodes Float32Array safely even when Buffer.byteOffset is unaligned", () => {
    const src = new Float32Array([0.5, -0.25, 1.25, 0.75]);
    const padded = Buffer.alloc(src.byteLength + 3);
    Buffer.from(src.buffer).copy(padded, 1);
    const unaligned = padded.subarray(1, 1 + src.byteLength);
    expect(unaligned.byteOffset % 4).toBe(1);

    const decoded = bufferToFloat32Array(unaligned);
    expect(decoded.length).toBe(4);
    expect(cosineSimilarity(src, decoded)).toBeCloseTo(1, 5);
  });

  it("ranks chunks matched by both FTS and Vector strictly above single-source matches via RRF", () => {
    const makeChunk = (id: number, source: "fts" | "vector", score: number): RetrievedChunk => ({
      id,
      chunkIndex: id,
      unitIndex: 1,
      unitLabel: "Unit 1",
      heading: "",
      content: `chunk ${id}`,
      score,
      source,
    });

    const fts = [makeChunk(1, "fts", 1.0), makeChunk(2, "fts", 0.9)];
    const vec = [makeChunk(3, "vector", 0.9), makeChunk(1, "vector", 0.55)];

    const fused = fuseWithRrf(fts, vec, 5);
    expect(fused[0].id).toBe(1);
    expect(fused[0].source).toBe("hybrid");
    expect(fused[0].score).toBeGreaterThan(fused[1].score);
  });

  it("supports unaccented Vietnamese FTS5 queries (including d -> đ) and respects allowFallback=false", async () => {
    const md = `# Giáo trình Đại số

## Chương 1: Đại số tuyến tính
Học tập thông minh với đại số tuyến tính và không gian vectơ nhiều chiều.

## Chương 2: Xác suất thống kê
Phân phối chuẩn và định lý giới hạn trung tâm trong thống kê ứng dụng.`;

    const doc = await ingestDocument({
      buffer: Buffer.from(md, "utf8"),
      fileName: "algebra.md",
    });

    const unaccentedHits = searchChunksFts(doc.id, "hoc tap dai so tuyen tinh", 5);
    expect(unaccentedHits.length).toBeGreaterThan(0);
    expect(unaccentedHits[0].content).toContain("đại số tuyến tính");

    // Non-existent query with allowFallback: false must return []
    const noHits = await hybridRetrieve(doc.id, "xyzzy_nonexistent_token_999", 5, {
      allowFallback: false,
    });
    expect(noHits).toEqual([]);

    // With default allowFallback: true (RAG mode), falls back to stratified chunks
    const fallbackHits = await hybridRetrieve(doc.id, "xyzzy_nonexistent_token_999", 3);
    expect(fallbackHits.length).toBeGreaterThan(0);
  });

  it("tracks embedding provenance, marks embeddings stale on TOC heading update, and locates matching selection chunks", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(`# Long Book\n\n## Chapter 1\nIntro content.`, "utf8"),
      fileName: "long.md",
    });

    const db = getDb();
    const sqlite = getSqlite();

    // Seed 5 chunks inside unitIndex=1 where target phrase lives in chunk #4 (not #0..#1)
    for (let i = 1; i <= 5; i++) {
      db.insert(schema.documentChunks)
        .values({
          documentId: doc.id,
          chunkIndex: 100 + i,
          unitIndex: 1,
          unitLabel: "Chapter 1",
          heading: "Chapter 1",
          content:
            i === 4
              ? "Deep discussion about eigenvalues and spectral decomposition in linear algebra."
              : `Unrelated filler paragraph number ${i} about basic setup.`,
        })
        .run();
    }

    const matched = getChunksMatchingSelection(
      doc.id,
      1,
      "eigenvalues and spectral decomposition",
      2
    );
    expect(matched.length).toBe(2);
    expect(
      matched.some((c) => c.content.includes("spectral decomposition"))
    ).toBe(true);

    // Seed an embedding provider + chunk embeddings, then verify stale tracking on TOC update
    const now = Date.now();
    db.insert(schema.aiProviders)
      .values({
        id: "prov_emb",
        name: "Embedder",
        providerType: "google",
        model: "gemini-2.5-flash",
        embeddingModel: "gemini-embedding-001",
        isDefaultChat: 1,
        isDefaultFast: 0,
        isDefaultEmbedding: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    // Strict lookup returns null for unknown ID instead of falling back
    expect(getProviderById("nonexistent_prov")).toBeNull();
    expect(getProviderById("prov_emb")?.id).toBe("prov_emb");

    const vecBuf = Buffer.from(new Float32Array([0.1, 0.2, 0.3]).buffer);
    db.update(schema.documentChunks)
      .set({
        embedding: vecBuf,
        embeddingModel: "gemini-embedding-001",
        embeddingDim: 3,
        embeddingUpdatedAt: now,
        embeddingStale: 0,
      })
      .where(eq(schema.documentChunks.documentId, doc.id))
      .run();

    const freshStats = getDocumentEmbeddingStats(doc.id);
    expect(freshStats.embeddedChunks).toBe(freshStats.totalChunks);
    expect(freshStats.staleChunks).toBe(0);

    // Verify busy_timeout pragma is configured
    const timeoutRow = sqlite.pragma("busy_timeout", { simple: true }) as number;
    expect(timeoutRow).toBeGreaterThanOrEqual(5000);

    // Updating TOC headings marks affected chunk embeddings stale
    updateDocumentToc(doc.id, [
      { id: "t1", title: "Renamed Chapter 1", unitIndex: 1, level: 1, source: "manual" },
    ]);
    const staleStats = getDocumentEmbeddingStats(doc.id);
    expect(staleStats.staleChunks).toBeGreaterThan(0);

    markDocumentEmbeddingsStale(doc.id);
    expect(getDocumentEmbeddingStats(doc.id).staleChunks).toBe(freshStats.totalChunks);

    // Boundary-aware truncation preserves whole sentences/paragraphs
    const truncated = truncateByBudget("First sentence. Second sentence.\n\nThird very long paragraph.", 35);
    expect(truncated).toBe("First sentence. Second sentence.");
  });
});
