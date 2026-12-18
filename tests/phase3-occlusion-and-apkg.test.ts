import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import JSZip from "jszip";
import { getNoteAssetsDir, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  createFlashcard,
  createOcclusionFlashcards,
  listFlashcards,
  updateOrReviewFlashcard,
} from "@/features/flashcards/server";
import {
  exportFlashcardsToAnkiApkg,
  formatTextForAnkiHtml,
} from "@/lib/learning/anki-apkg";

// Minimal valid 1x1 PNG (68 bytes)
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

describe("Phase 3: Image Occlusion cards & Anki .apkg export", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Human Anatomy\n\n## Heart Diagram\nThe left ventricle pumps oxygenated blood into the aorta.",
        "utf8"
      ),
      fileName: "anatomy.md",
    });
    docId = doc.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates N independent Image Occlusion FSRS cards sharing one stored asset and siblingGroupId", () => {
    const created = createOcclusionFlashcards({
      action: "create-occlusion",
      documentId: docId,
      unitIndex: 1,
      unitLabel: "Trang 1",
      title: "Heart Chambers",
      imageDataUrl: TINY_PNG_DATA_URL,
      hideMode: "hide_all_guess_one",
      locale: "en",
      masks: [
        { id: "m1", x: 0.1, y: 0.2, w: 0.2, h: 0.1, label: "Left Atrium" },
        { id: "m2", x: 0.5, y: 0.6, w: 0.25, h: 0.12, label: "Aorta" },
      ],
    });

    expect(created.flashcards).toHaveLength(2);
    expect(created.imageAssetUrl).toMatch(/^\/api\/notes\/assets\/occ_.*\.png$/);
    expect(created.siblingGroupId).toBeTruthy();

    const assetFile = path.join(
      getNoteAssetsDir(),
      path.basename(created.imageAssetUrl)
    );
    expect(fs.existsSync(assetFile)).toBe(true);

    const listed = listFlashcards({ documentId: docId });
    expect(listed.flashcards).toHaveLength(2);
    const first = listed.flashcards.find((c) => c.id === created.flashcards[0].id);
    expect(first?.cardType).toBe("image_occlusion");
    expect(first?.occlusionData?.activeMaskId).toBe("m1");
    expect(first?.occlusionData?.masks).toHaveLength(2);

    // Reviewing mask #1 automatically buries its sibling mask #2 for the rest of today
    const rev = updateOrReviewFlashcard(created.flashcards[0].id!, {
      rating: "good",
    });
    expect(rev.buriedSiblingIds).toEqual([created.flashcards[1].id]);
  });

  it("rejects unsafe SVG data URLs in Image Occlusion creation", () => {
    const svgUrl = `data:image/svg+xml;base64,${Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64")}`;
    expect(() =>
      createOcclusionFlashcards({
        action: "create-occlusion",
        documentId: docId,
        unitIndex: 1,
        unitLabel: "Trang 1",
        title: "Unsafe SVG",
        imageDataUrl: svgUrl,
        hideMode: "hide_all_guess_one",
        locale: "en",
        masks: [{ id: "m1", x: 0.1, y: 0.1, w: 0.2, h: 0.2, label: "XSS" }],
      })
    ).toThrow();
  });

  it("converts Markdown and KaTeX delimiters cleanly to Anki MathJax HTML", () => {
    const html = formatTextForAnkiHtml(
      "Energy: $E = mc^2$ and **bold** with <script>x</script>\n$$\\sum_{i=1}^n i$$"
    );
    expect(html).toContain("\\(E = mc^2\\)");
    expect(html).toContain("\\[\\sum_{i=1}^n i\\]");
    expect(html).toContain("<b>bold</b>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("exports Basic, Cloze, and Image Occlusion cards into a valid Anki .apkg archive with deduplicated media", async () => {
    createFlashcard({
      documentId: docId,
      front: "Compute $F = ma$ for a $2\\text{ kg}$ mass.",
      back: "Force is proportional to **acceleration**.",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Section 1",
    });

    createFlashcard({
      documentId: docId,
      front: "The {{c1::left ventricle}} pumps blood into the {{c2::aorta}}.",
      back: "Systemic circulation",
      cardType: "cloze",
      unitIndex: 1,
      unitLabel: "Section 1",
    });

    createOcclusionFlashcards({
      action: "create-occlusion",
      documentId: docId,
      unitIndex: 1,
      unitLabel: "Section 1",
      title: "Heart",
      imageDataUrl: TINY_PNG_DATA_URL,
      hideMode: "hide_all_guess_one",
      locale: "en",
      masks: [
        { id: "m1", x: 0.1, y: 0.1, w: 0.2, h: 0.2, label: "Ventricle" },
        { id: "m2", x: 0.4, y: 0.4, w: 0.2, h: 0.2, label: "Aorta" },
      ],
    });

    const { flashcards } = listFlashcards({ documentId: docId });
    expect(flashcards).toHaveLength(4);

    const apkgBuf = await exportFlashcardsToAnkiApkg({
      deckName: "Human Anatomy",
      flashcards,
      assetsDir: getNoteAssetsDir(),
    });

    const zip = await JSZip.loadAsync(apkgBuf);
    expect(zip.file("collection.anki21")).toBeTruthy();
    expect(zip.file("media")).toBeTruthy();

    // Only 1 deduplicated PNG media file for both Image Occlusion cards
    const mediaManifest = JSON.parse(
      await zip.file("media")!.async("string")
    ) as Record<string, string>;
    expect(Object.keys(mediaManifest)).toEqual(["0"]);
    expect(mediaManifest["0"]).toMatch(/^occ_.*\.png$/);
    expect(zip.file("0")).toBeTruthy();

    // Inspect SQLite collection.anki21 directly
    const extractedDbPath = path.join(tmpDir, "verify_collection.anki21");
    fs.writeFileSync(
      extractedDbPath,
      await zip.file("collection.anki21")!.async("nodebuffer")
    );
    const ankiDb = new Database(extractedDbPath, { readonly: true });
    try {
      const notes = ankiDb
        .prepare("SELECT mid, flds FROM notes")
        .all() as Array<{ mid: number; flds: string }>;
      const cards = ankiDb
        .prepare("SELECT nid, ord FROM cards")
        .all() as Array<{ nid: number; ord: number }>;

      expect(notes).toHaveLength(4);
      // 1 Basic + 2 Cloze ordinals (c1, c2) + 2 Image Occlusion = 5 Anki cards
      expect(cards).toHaveLength(5);

      const allFields = notes.map((n) => n.flds).join("\n");
      expect(allFields).toContain("\\(F = ma\\)");
      expect(allFields).toContain("{{c1::left ventricle}}");
      expect(allFields).toContain(`<img src="${mediaManifest["0"]}" />`);
    } finally {
      ankiDb.close();
    }
  });
});
