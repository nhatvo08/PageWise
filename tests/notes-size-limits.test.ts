import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import {
  CANVAS_MAX_EDGES,
  CANVAS_MAX_NODES,
  CANVAS_MAX_NODE_TEXT_BYTES,
  createNoteSchema,
  exportVaultToZip,
  importVaultFromZip,
  jsonCanvasDataSchema,
  NOTE_MAX_CONTENT_BYTES,
  truncateUtf8Bytes,
  updateNoteSchema,
  utf8ByteLength,
} from "@/features/notes/server";

describe("Notes & Canvas 5 MB / 10 MB size limits", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-limits-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.PAGEWISE_DATA_DIR;
  });

  it("measures UTF-8 byte length accurately for Vietnamese and emoji", () => {
    expect(utf8ByteLength("abc")).toBe(3);
    expect(utf8ByteLength("tiếng Việt")).toBe(Buffer.byteLength("tiếng Việt", "utf8"));
    expect(utf8ByteLength("🚀")).toBe(4);
  });

  it("truncates UTF-8 text without exceeding byte cap or splitting surrogate pairs", () => {
    const sample = "Xin chào 🚀 thế giới!";
    const trimmed = truncateUtf8Bytes(sample, 12);
    expect(utf8ByteLength(trimmed)).toBeLessThanOrEqual(12);
    expect(() => decodeURIComponent(encodeURIComponent(trimmed))).not.toThrow();
    expect(truncateUtf8Bytes("short", 100)).toBe("short");
  });

  it("accepts notes up to 5 MB UTF-8 and rejects above 5 MB UTF-8", () => {
    const validAscii = "a".repeat(NOTE_MAX_CONTENT_BYTES);
    expect(createNoteSchema.safeParse({ title: "Big", content: validAscii }).success).toBe(true);
    expect(updateNoteSchema.safeParse({ content: validAscii }).success).toBe(true);

    const overAscii = "a".repeat(NOTE_MAX_CONTENT_BYTES + 1);
    expect(createNoteSchema.safeParse({ title: "TooBig", content: overAscii }).success).toBe(false);

    // 2.7M 'é' chars = 2.7M chars (< 5M chars) but 5.4M UTF-8 bytes (> 5 MiB)
    const overUtf8 = "é".repeat(2_700_000);
    expect(overUtf8.length).toBeLessThan(NOTE_MAX_CONTENT_BYTES);
    expect(utf8ByteLength(overUtf8)).toBeGreaterThan(NOTE_MAX_CONTENT_BYTES);
    expect(createNoteSchema.safeParse({ title: "TooBigVi", content: overUtf8 }).success).toBe(false);
  });

  it("supports expanded canvas caps (2000 nodes / 6000 edges / 500 KB node text)", () => {
    const okNodeText = "x".repeat(CANVAS_MAX_NODE_TEXT_BYTES);
    const overNodeText = "x".repeat(CANVAS_MAX_NODE_TEXT_BYTES + 1);

    expect(
      jsonCanvasDataSchema.safeParse({
        nodes: [{ id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: okNodeText }],
        edges: [],
      }).success
    ).toBe(true);

    expect(
      jsonCanvasDataSchema.safeParse({
        nodes: [{ id: "n1", type: "text", x: 0, y: 0, width: 200, height: 100, text: overNodeText }],
        edges: [],
      }).success
    ).toBe(false);

    const nodes = Array.from({ length: 1000 }, (_, i) => ({
      id: `n${i}`,
      type: "text" as const,
      x: (i % 40) * 280,
      y: Math.floor(i / 40) * 160,
      width: 240,
      height: 120,
      text: `Node ${i}`,
    }));
    expect(jsonCanvasDataSchema.safeParse({ nodes, edges: [] }).success).toBe(true);
    expect(CANVAS_MAX_NODES).toBe(2000);
    expect(CANVAS_MAX_EDGES).toBe(6000);
  });

  it("round-trips a > 2 MB markdown note through Vault ZIP import/export", async () => {
    const bigBody = "# Large Note\n\n" + "Tiếng Việt mẫu để kiểm tra giới hạn 5 MB. ".repeat(60_000);
    expect(utf8ByteLength(bigBody)).toBeGreaterThan(2.5 * 1024 * 1024);
    expect(utf8ByteLength(bigBody)).toBeLessThan(NOTE_MAX_CONTENT_BYTES);

    const zip = new JSZip();
    zip.file("Large.md", bigBody);
    const zipBuf = await zip.generateAsync({ type: "nodebuffer" });

    const summary = await importVaultFromZip(zipBuf);
    expect(summary.notesImported).toBe(1);

    const exportedBuf = await exportVaultToZip();
    const exportedZip = await JSZip.loadAsync(exportedBuf);
    const exportedText = await exportedZip.file("Large.md")!.async("string");
    expect(exportedText.length).toBeGreaterThan(2_000_000);
  });
});
