import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { pptxAdapter } from "@/lib/adapters/pptx";
import { buildTocGuidedClusters } from "@/lib/ai/retrieval";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { resolveSafeDocumentMediaPath } from "@/lib/security/media-path";
import {
  crossDocAiSchema,
  noteAiSchema,
  runNoteAiAction,
} from "@/features/notes/server";
import { runVisionAnalysis, visionRequestSchema } from "@/features/vision/server";

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=";
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

async function buildSamplePptxWithMedia(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "ppt/presentation.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
  </p:sldIdLst>
</p:presentation>`
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
</Relationships>`
  );
  zip.file(
    "ppt/slides/slide1.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:p><a:r><a:t>Neural Architecture Diagram</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:nvPr/></p:nvSpPr>
        <p:txBody><a:p><a:r><a:t>Attention layer connects encoder and decoder.</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`
  );
  zip.file(
    "ppt/slides/_rels/slide1.xml.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/diagram.png"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/unsafe.svg"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../../../etc/passwd.png"/>
</Relationships>`
  );
  zip.file("ppt/media/diagram.png", Buffer.from(TINY_PNG_BASE64, "base64"));
  zip.file("ppt/media/unsafe.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("Phase 4 — Deep Reading Synthesis, Cross-Doc Hub & Multimodal Vision", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase4-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.PAGEWISE_DATA_DIR;
  });

  it("clusters long books hierarchically along TOC chapter boundaries", () => {
    const chunks = Array.from({ length: 40 }, (_, i) => ({
      id: i + 1,
      chunkIndex: i,
      unitIndex: i + 1,
      unitLabel: `Trang ${i + 1}`,
    }));
    const tocJson = JSON.stringify([
      { title: "Chapter 1: Foundations", unitIndex: 1, level: 1 },
      { title: "Chapter 2: Core Theory", unitIndex: 11, level: 1 },
      { title: "Chapter 3: Applications", unitIndex: 21, level: 1 },
      { title: "Chapter 4: Case Studies", unitIndex: 31, level: 1 },
    ]);

    const clusters = buildTocGuidedClusters(chunks, tocJson, 6);
    expect(clusters).toHaveLength(4);
    expect(clusters[0].label).toBe("Chapter 1: Foundations");
    expect(clusters[0].chunks).toHaveLength(10);
    expect(clusters[3].label).toBe("Chapter 4: Case Studies");
    expect(clusters[3].chunks[0].unitIndex).toBe(31);
  });

  it("extracts safe PPTX slide images and blocks SVG/zip-slip and path traversal", async () => {
    const pptxBuf = await buildSamplePptxWithMedia();
    const parsed = await pptxAdapter.parse(pptxBuf, "architecture.pptx");

    expect(parsed.extractedMedia).toHaveLength(1);
    expect(parsed.extractedMedia?.[0].relativePath).toBe("slide1_img1.png");

    const slidePayload = JSON.parse(parsed.sections[0].content) as {
      title: string;
      bullets: string[];
      images: Array<{ file: string; alt: string }>;
    };
    expect(slidePayload.images).toHaveLength(1);
    expect(slidePayload.images[0].file).toBe("slide1_img1.png");

    const ingested = await ingestDocument({
      buffer: pptxBuf,
      fileName: "architecture.pptx",
      fileType: "pptx",
    });

    const valid = resolveSafeDocumentMediaPath(ingested.id, ["slide1_img1.png"]);
    expect(valid).not.toBeNull();
    expect(valid?.contentType).toBe("image/png");

    expect(
      resolveSafeDocumentMediaPath(ingested.id, ["..", `${ingested.id}.pptx`])
    ).toBeNull();
    expect(
      resolveSafeDocumentMediaPath("../evil", ["slide1_img1.png"])
    ).toBeNull();

    // Create a real SVG file and a symlink escaping the media root: both must
    // be rejected for the right reason, not merely because the files are absent.
    const mediaDir = path.join(tmpDir, "uploads", `${ingested.id}_media`);
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(
      path.join(mediaDir, "unsafe.svg"),
      "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
      "utf8"
    );
    expect(
      resolveSafeDocumentMediaPath(ingested.id, ["unsafe.svg"])
    ).toBeNull();

    const outsidePng = path.join(tmpDir, "outside.png");
    fs.writeFileSync(
      outsidePng,
      Buffer.from(TINY_PNG_BASE64, "base64")
    );
    const linkPath = path.join(mediaDir, "link.png");
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsidePng, linkPath);
      symlinkCreated = true;
    } catch {
      // Windows may require elevated privileges for symlinks.
    }
    if (symlinkCreated) {
      expect(resolveSafeDocumentMediaPath(ingested.id, ["link.png"])).toBeNull();
    }
  });

  it("validates synthesize_highlights & cross-doc schemas and guards empty highlights", async () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc_p4",
        title: "Deep Learning Book",
        author: "Author",
        fileType: "md",
        fileName: "dl.md",
        filePath: "doc_p4.md",
        fileSize: 100,
        totalUnits: 2,
        currentUnit: 1,
        readingProgress: 0,
        tocJson: "[]",
        renderedJson: "[]",
        tagsJson: "[]",
        folder: "",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    db.insert(schema.aiProviders)
      .values({
        id: "prov_p4",
        name: "Gemini",
        providerType: "google",
        baseUrl: "",
        apiKeyEncrypted: "",
        model: "gemini-2.5-flash",
        embeddingModel: "gemini-embedding-001",
        isDefaultChat: 1,
        isDefaultFast: 1,
        isDefaultEmbedding: 0,
        temperature: 0.4,
        maxTokens: 2048,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const parsedNoteAi = noteAiSchema.parse({
      action: "synthesize_highlights",
      documentId: "doc_p4",
      locale: "vi",
    });
    await expect(runNoteAiAction(parsedNoteAi)).rejects.toThrow(/highlight/i);

    const badCrossDoc = crossDocAiSchema.safeParse({
      action: "compare_synthesize",
      noteIds: ["note_1"],
      documentIds: [],
    });
    expect(badCrossDoc.success).toBe(false);

    const okCrossDoc = crossDocAiSchema.safeParse({
      action: "interleaved_flashcards",
      noteIds: ["note_1"],
      documentIds: ["doc_p4"],
      count: 6,
      locale: "en",
    });
    expect(okCrossDoc.success).toBe(true);
  });

  it("validates Vision image MIME/size limits and rejects non-vision models clearly", async () => {
    const ok = parseAndValidateImageDataUrl(TINY_PNG_DATA_URL, "en");
    expect(ok.mediaType).toBe("image/png");
    expect(ok.byteLength).toBeGreaterThan(20);

    expect(() =>
      parseAndValidateImageDataUrl(
        "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        "en"
      )
    ).toThrow(/PNG, JPEG, or WebP/i);

    const oversized = `data:image/png;base64,${"A".repeat(6_000_000)}`;
    expect(() => parseAndValidateImageDataUrl(oversized, "en")).toThrow(
      /4 MB/i
    );

    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc_vis",
        title: "Charts Doc",
        author: "",
        fileType: "pdf",
        fileName: "charts.pdf",
        filePath: "doc_vis.pdf",
        fileSize: 100,
        totalUnits: 1,
        currentUnit: 1,
        readingProgress: 0,
        tocJson: "[]",
        renderedJson: "[]",
        tagsJson: "[]",
        folder: "",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    db.insert(schema.aiProviders)
      .values({
        id: "prov_text_only",
        name: "Local DeepSeek",
        providerType: "openai-compatible",
        baseUrl: "http://localhost:11434/v1",
        apiKeyEncrypted: "",
        model: "deepseek-r1:8b",
        embeddingModel: "",
        isDefaultChat: 1,
        isDefaultFast: 1,
        isDefaultEmbedding: 0,
        temperature: 0.4,
        maxTokens: 2048,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const payload = visionRequestSchema.parse({
      documentId: "doc_vis",
      unitIndex: 1,
      action: "explain_diagram",
      imageDataUrl: TINY_PNG_DATA_URL,
      locale: "en",
    });

    await expect(runVisionAnalysis(payload)).rejects.toThrow(
      /does not support Vision/i
    );
  });
});
