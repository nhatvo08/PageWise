import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, getVecExtensionState, resetDbForTests, schema } from "@/db";
import { backfillDocumentBlobsToVec, upsertVecChunks } from "@/db/vec";
import { apiFetch } from "@/shared/api/http-client";
import { evaluateApiMutation, verifyBasicAuth } from "@/lib/security/request-guard";
import { isPrivateOrLocalIp, validateExternalUrlSyntax } from "@/lib/security/url-guard";
import { extractJsonPayload } from "@/lib/ai/structured";
import { extractJsonArrayAfterKey } from "@/lib/adapters/media";
import { docxAdapter } from "@/lib/adapters/docx";
import { epubAdapter } from "@/lib/adapters/epub";
import { buildPageVisualLines } from "@/lib/adapters/pdf-layout";
import { ingestDocument } from "@/lib/adapters";
import { formatTextForAnkiHtml } from "@/lib/learning/anki-apkg";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import {
  createProvider,
  createProviderSchema,
  listProviders,
  updateProvider,
  updateProviderSchema,
} from "@/features/settings/server";
import { persistOcrPageText } from "@/features/vision/server";
import { getDashboardSummary } from "@/features/dashboard/server";
import { getTodayKey } from "@/lib/utils";

describe("Bugfix Audit — Core Infra, Security, AI JSON, Adapters & Learning", () => {
  it("sets Content-Type: application/json on body-less POST/PUT/PATCH in apiFetch so middleware accepts it", async () => {
    const origFetch = globalThis.fetch;
    let capturedHeaders: Headers | null = null;
    globalThis.fetch = vi.fn(async (_input, init) => {
      capturedHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      await apiFetch("/api/courses/c1/studio/s1/convert-source", { method: "POST" });
      expect(capturedHeaders).not.toBeNull();
      expect(capturedHeaders!.get("content-type")).toBe("application/json");

      const guard = evaluateApiMutation({
        method: "POST",
        headers: capturedHeaders!,
        pathname: "/api/courses/c1/studio/s1/convert-source",
        requestHost: "localhost:3000",
      });
      expect(guard.ok).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("verifies HTTP Basic Auth with UTF-8 non-ASCII credentials", () => {
    const user = "người_dùng";
    const pass = "mật_khẩu_日本語_123!";
    const encoded = Buffer.from(`${user}:${pass}`, "utf8").toString("base64");
    expect(verifyBasicAuth(`Basic ${encoded}`, user, pass)).toBe(true);
    expect(verifyBasicAuth(`Basic ${encoded}`, user, "wrong")).toBe(false);
  });

  it("blocks FQDN trailing-dot local hostnames and reserved IPv6 blocks in SSRF guard", () => {
    expect(() => validateExternalUrlSyntax("http://localhost./")).toThrow();
    expect(() => validateExternalUrlSyntax("http://sub.localhost./")).toThrow();
    expect(() => validateExternalUrlSyntax("http://printer.local./")).toThrow();
    expect(() => validateExternalUrlSyntax("http://metadata.google.internal./")).toThrow();

    expect(isPrivateOrLocalIp("fec0::1")).toBe(true);
    expect(isPrivateOrLocalIp("::ffff:0:127.0.0.1")).toBe(true);
    expect(isPrivateOrLocalIp("100::1")).toBe(true);
    expect(isPrivateOrLocalIp("2606:4700:4700::1111")).toBe(false);
  });

  it("preserves valid JSON newline/tab escapes while still rescuing LaTeX math escapes", () => {
    const validCodeJson = JSON.stringify({
      explanation: "Step 1:\ni = 1\ne = 2.718\nu = x + 1",
      code: "Items:\narr[0] = 5\nmap[k] = 1",
      table: "col1\to\ttext",
    });
    const extracted = extractJsonPayload(validCodeJson, "object");
    expect(extracted).toBeTruthy();
    expect(JSON.parse(extracted!)).toEqual(JSON.parse(validCodeJson));

    // LaTeX inside math spans and unmistakable commands remain rescued
    const brokenLatex = `{"formula":"$ \\ne $ and \\frac{a}{b} + \\theta"}`;
    const extractedLatex = extractJsonPayload(brokenLatex, "object");
    expect(extractedLatex).toBeTruthy();
    const parsedLatex = JSON.parse(extractedLatex!);
    expect(parsedLatex.formula).toBe("$ \\ne $ and \\frac{a}{b} + \\theta");
  });

  it("extracts nested YouTube captionTracks JSON arrays containing runs and brackets in strings", () => {
    const html = `<script>var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://example.com/timedtext","name":{"runs":[{"text":"English [CC]"}]},"languageCode":"en","kind":"asr"}]}}};</script>`;
    const raw = extractJsonArrayAfterKey(html, '"captionTracks":');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Array<{ languageCode: string; name: { runs: Array<{ text: string }> } }>;
    expect(parsed).toHaveLength(1);
    expect(parsed[0].languageCode).toBe("en");
    expect(parsed[0].name.runs[0].text).toBe("English [CC]");
  });

  it("treats DOCX <w:outlineLvl w:val='9'/> as body text rather than a heading", async () => {
    const zip = new JSZip();
    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
            <w:r><w:t>Chapter 1 Real Heading</w:t></w:r>
          </w:p>
          <w:p>
            <w:pPr><w:outlineLvl w:val="9"/></w:pPr>
            <w:r><w:t>Normal body paragraph explicitly marked outlineLvl 9 should not become a TOC heading.</w:t></w:r>
          </w:p>
        </w:body>
      </w:document>`
    );
    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await docxAdapter.parse(buf, "outline9.docx");
    expect(parsed.toc.some((item) => item.title.includes("outlineLvl 9"))).toBe(false);
  });

  it("keeps strict top-to-bottom line order in PDF layout reconstruction on tight y coordinates", () => {
    const items = [
      { str: "BottomLine", transform: [10, 0, 0, 10, 50, 94], width: 60, height: 10 },
      { str: "TopLine", transform: [10, 0, 0, 10, 200, 100], width: 50, height: 10 },
      { str: "MidLine", transform: [10, 0, 0, 10, 100, 97], width: 50, height: 10 },
    ];
    const layout = buildPageVisualLines(1, items, undefined, 612);
    expect(layout.lines[0].y).toBeGreaterThanOrEqual(layout.lines[layout.lines.length - 1].y);
    expect(layout.plainLines.join(" ").indexOf("TopLine")).toBeLessThan(
      layout.plainLines.join(" ").indexOf("BottomLine")
    );
  });

  it("strips <style> and <script> content from EPUB plainText and RAG chunks", async () => {
    const zip = new JSZip();
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test EPUB</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><body><style>.secret-css{font-weight:bold}</style><script>alert(1)</script><h1>Chapter One</h1><p>Clean readable body content for indexing and study.</p></body></html>`
    );
    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await epubAdapter.parse(buf, "sample.epub");
    const allChunkText = parsed.chunks.map((c) => c.content).join("\n");
    expect(allChunkText).toContain("Clean readable body content");
    expect(allChunkText).not.toContain("secret-css");
    expect(allChunkText).not.toContain("alert(1)");
  });

  it("preserves special dollar sequences ($&, $$) when restoring Anki math tokens", () => {
    const html = formatTextForAnkiHtml("$$\\$& 100$$");
    expect(html).not.toContain("@@PW_MATH_0@@");
    expect(html).toContain("\\$&amp; 100");
  });
});

describe("Bugfix Audit — DB-backed Core, Settings, Vision OCR, Mastery & Dashboard", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-bugfix-core-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("keeps remainingMinutes > 0 when daily reading goal is not yet reached (29m01s / 30m)", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Title\n\nSome content for study mastery tracking.", "utf8"),
      fileName: "mastery.md",
    });
    const db = getDb();
    const now = Date.now();
    db.insert(schema.appSettings)
      .values({ key: "dailyGoalMinutes", value: "30", updatedAt: now })
      .run();
    db.insert(schema.readingLogs)
      .values({
        id: "log_1",
        documentId: doc.id,
        dateKey: getTodayKey(),
        durationSeconds: 29 * 60 + 1,
        unitsRead: 1,
        updatedAt: now,
      })
      .run();

    const mastery = computeDocumentMastery(doc.id);
    expect(mastery.goalReached).toBe(false);
    expect(mastery.remainingMinutes).toBe(1);
  });

  it("preserves previously saved provider options on partial PATCH updates (no Zod v4 default wipe)", () => {
    const created = createProvider(
      createProviderSchema.parse({
        name: "Custom Gateway",
        providerType: "openai-compatible",
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "llama3.1",
        options: {
          systemPromptPrefix: "Always answer concisely.",
          customHeaders: { "X-Team": "research" },
          reasoningEffort: "high",
          timeoutMs: 60000,
        },
      })
    );

    const parsedPatch = updateProviderSchema.parse({
      options: { timeoutMs: 30000 },
    });
    updateProvider(created.id, parsedPatch);

    const updated = listProviders().find((p) => p.id === created.id)!;
    expect(updated.options.timeoutMs).toBe(30000);
    expect(updated.options.systemPromptPrefix).toBe("Always answer concisely.");
    expect(updated.options.customHeaders).toEqual({ "X-Team": "research" });
    expect(updated.options.reasoningEffort).toBe("high");
  });

  it("rejects out-of-range OCR unitIndex (400) and empty OCR output (422) without deleting existing chunks", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Page 1\n\nExisting indexed text that must survive empty OCR.", "utf8"),
      fileName: "scan.md",
    });
    const db = getDb();
    db.update(schema.documents)
      .set({ scannedPagesJson: JSON.stringify([1]) })
      .where(eq(schema.documents.id, doc.id))
      .run();

    expect(() =>
      persistOcrPageText({ documentId: doc.id, unitIndex: 99, extractedText: "hello" })
    ).toThrow(/out of range/i);

    expect(() =>
      persistOcrPageText({
        documentId: doc.id,
        unitIndex: 1,
        extractedText: "<think>only reasoning</think>   ",
      })
    ).toThrow();

    const chunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, doc.id))
      .all();
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].content).toContain("Existing indexed text");

    const updatedDoc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, doc.id))
      .get();
    expect(JSON.parse(updatedDoc!.scannedPagesJson)).toEqual([1]);
  });

  it("counts flashcard-only review days older than 84 days toward historical bestStreakDays", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Deck\n\nContent", "utf8"),
      fileName: "deck.md",
    });
    const db = getDb();
    const now = Date.now();
    const fsrs = createInitialFsrsState(new Date(now));
    db.insert(schema.flashcards)
      .values({
        id: "fc_old",
        documentId: doc.id,
        front: "Q",
        back: "A",
        ...fsrs,
        createdAt: now,
      })
      .run();

    // 5 consecutive flashcard-only review days from 120..116 days ago (> 84-day chart window)
    const dayMs = 24 * 60 * 60 * 1000;
    for (let offset = 120; offset >= 116; offset--) {
      db.insert(schema.flashcardReviews)
        .values({
          id: `rev_${offset}`,
          flashcardId: "fc_old",
          documentId: doc.id,
          rating: "good",
          stateBefore: 0,
          stateAfter: 2,
          stabilityAfter: 1,
          difficultyAfter: 5,
          scheduledDays: 1,
          hintUsed: 0,
          reviewedAt: now - offset * dayMs,
        })
        .run();
    }

    const summary = getDashboardSummary();
    expect(summary.kpis.bestStreakDays).toBeGreaterThanOrEqual(5);
  });

  it("purges stale vectors and syncs unindexed docs accurately per document in backfillDocumentBlobsToVec", async () => {
    if (!getVecExtensionState().available) return;

    const docA = await ingestDocument({
      buffer: Buffer.from("# Doc A\n\nAlpha fresh content.", "utf8"),
      fileName: "a.md",
    });
    const docB = await ingestDocument({
      buffer: Buffer.from("# Doc B\n\nBeta stale content.", "utf8"),
      fileName: "b.md",
    });

    const db = getDb();
    const sqlite = getSqlite();
    const vec = new Float32Array([1, 0, 0, 0]);
    const buf = Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength);

    const chunkA = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docA.id))
      .get()!;
    const chunkB = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docB.id))
      .get()!;

    // docA has 1 fresh BLOB (not yet in vec); docB has 1 stale row already in vec
    db.update(schema.documentChunks)
      .set({ embedding: buf, embeddingDim: 4, embeddingModel: "m1", embeddingStale: 0 })
      .where(eq(schema.documentChunks.id, chunkA.id))
      .run();
    db.update(schema.documentChunks)
      .set({ embedding: buf, embeddingDim: 4, embeddingModel: "m1", embeddingStale: 1 })
      .where(eq(schema.documentChunks.id, chunkB.id))
      .run();

    expect(
      upsertVecChunks(
        sqlite,
        [{ chunkId: chunkB.id, documentId: docB.id, embedding: buf, dim: 4 }],
        "m1"
      )
    ).toBe(true);

    // Aggregate counts are equal (1 expected vs 1 indexed), yet docA is missing and docB is stale!
    expect(backfillDocumentBlobsToVec(sqlite, [docA.id, docB.id], 4, "m1")).toBe(true);

    const rowsA = sqlite
      .prepare("SELECT chunk_id FROM vec_document_chunks WHERE document_id = ?")
      .all(docA.id);
    const rowsB = sqlite
      .prepare("SELECT chunk_id FROM vec_document_chunks WHERE document_id = ?")
      .all(docB.id);
    expect(rowsA).toHaveLength(1);
    expect(rowsB).toHaveLength(0);
  });
});
