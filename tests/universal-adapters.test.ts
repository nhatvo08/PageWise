import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
let dir: string;
const original = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pagewise-v2-"));
  process.env.PAGEWISE_DATA_DIR = dir;
  resetDbForTests();
});
afterEach(() => {
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
  if (original === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = original;
  vi.clearAllMocks();
});
import { detectFileType, parseDocumentBuffer } from "@/lib/adapters";
import { documentFormatRegistry, documentAdapterRegistry } from "@/core";
import { extractDocument } from "@/lib/adapters/multimodal-enrich";
import { GET } from "@/app/api/documents/[id]/file/route";
import { getSqlite } from "@/db";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import * as XLS from "@e965/xlsx";
const file = (id: string, range?: string) =>
  GET(new Request("http://localhost/", { headers: range ? { range } : {} }), { params: Promise.resolve({ id }) });
it("handles delimited text, quotes, embedded line breaks and row anchors", async () => {
  const doc = await parseDocumentBuffer(Buffer.from('a,b\r\n"one,\ntwo","He said ""hi"""'), "data.csv");
  expect(JSON.parse(doc.sections[0].content).rows[1]).toEqual(["one,\ntwo", 'He said "hi"']);
  expect(doc.chunks[0].content).toContain("R2 |");
  const tsv = await ingestDocument({ fileName: "t.TSV", buffer: Buffer.from("a\tb\n".repeat(210)) });
  expect(tsv.totalUnits).toBe(2);
});
it("reads real BIFF and OOXML workbooks, formula results and sheet titles", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Revenue").addRow(["Tax", 12]);
  book.addWorksheet("Next").addRow([{ formula: "1+2", result: 3 }]);
  const doc = await ingestDocument({ fileName: "data.xlsx", buffer: Buffer.from(await book.xlsx.writeBuffer()) });
  expect(doc.totalUnits).toBe(2);
  const legacy = XLS.utils.book_new();
  XLS.utils.book_append_sheet(legacy, XLS.utils.aoa_to_sheet([["legacy", 4]]), "BIFF");
  const parsed = await parseDocumentBuffer(XLS.write(legacy, { bookType: "xls", type: "buffer" }), "sheet.xls");
  expect(parsed.sections[0].content).toContain("legacy");
});
it("registers attachments and retains an inert fallback", async () => {
  for (const ext of ["png", "mp3", "mp4", "xlsx", "csv", "py", "bin"]) {
    const type = detectFileType("x." + ext);
    expect(documentFormatRegistry.has(type)).toBe(true);
    expect(documentAdapterRegistry.has("adapter." + type)).toBe(true);
  }
  const zip = new JSZip();
  zip.file("notes.txt", "example");
  const archive = await ingestDocument({ fileName: "x.zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) });
  expect(archive.chunkCount).toBe(1);
  const binary = await ingestDocument({ fileName: "unknown.xyz", buffer: Buffer.from([0, 255]) });
  expect(binary.fileType).toBe("file");
  expect(binary.chunkCount).toBe(0);
  expect((await file(binary.id)).headers.get("content-disposition")).toContain("attachment");
  await expect(parseDocumentBuffer(Buffer.alloc(0), "a.exe")).rejects.toThrow(/Empty/);
});
it("indexes notebook outputs and builds a symbol TOC", async () => {
  const code = await parseDocumentBuffer(Buffer.from("def read():\n".repeat(251)), "a.py");
  expect(code.totalUnits).toBe(2);
  expect(code.toc.some((x) => x.title === "read")).toBe(true);
  const book = await ingestDocument({
    fileName: "analysis.ipynb",
    buffer: Buffer.from(
      JSON.stringify({
        cells: [
          { cell_type: "markdown", source: "Title" },
          { cell_type: "code", source: ["print(42)"], outputs: [{ text: ["42"] }] },
        ],
      }),
    ),
  });
  expect(book.chunkCount).toBe(2);
});
it("serves seekable media and indexes manual transcripts without duplicate old text", async () => {
  for (const ext of ["mp3", "mp4"]) {
    const doc = await ingestDocument({ fileName: "clip." + ext, buffer: Buffer.from("0123456789") });
    const res = await file(doc.id, "bytes=3-6");
    expect(res.status).toBe(206);
    expect(await res.text()).toBe("3456");
    expect(res.headers.get("content-range")).toBe("bytes 3-6/10");
    expect(await (await file(doc.id, "bytes=-2")).text()).toBe("89");
    expect((await file(doc.id, "bytes=11-")).status).toBe(416);
    await extractDocument(doc.id, "[00:03] alpha");
    await extractDocument(doc.id, "[00:04] beta");
    expect(getSqlite().prepare("select content from document_chunks where document_id=?").all(doc.id)).toEqual([
      { content: "[00:04] beta" },
    ]);
  }
});
it("keeps SVG sandboxed and raster images inline", async () => {
  const svg = await ingestDocument({
    fileName: "asset.svg",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="55"></svg>'),
  });
  const response = await file(svg.id);
  expect(response.headers.get("content-security-policy")).toBe("sandbox");
  expect(response.headers.get("content-disposition")).toMatch(/attachment/);
  const png = await ingestDocument({
    fileName: "img.png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRxoAAAAASUVORK5CYII=", "base64"),
  });
  expect((await file(png.id)).headers.get("content-type")).toBe("image/png");
  expect(png.chunkCount).toBe(0);
});

it("removes a temporary large Gemini file even when inference fails", async () => {
  const { withGeminiFile } = await import("@/lib/adapters/gemini-file");
  const origin = "https://generativelanguage.googleapis.com";
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { headers: { "x-goog-upload-url": origin + "/upload" } }))
    .mockResolvedValueOnce(Response.json({ file: { state: "ACTIVE", name: "files/123", uri: origin + "/v1beta/files/123" } }))
    .mockResolvedValueOnce(new Response());
  vi.stubGlobal("fetch", request);
  try {
    await expect(
      withGeminiFile("test", origin, Buffer.from("test"), "video/mp4", async () => {
        throw Error("inference");
      }),
    ).rejects.toThrow("inference");
    expect(request).toHaveBeenLastCalledWith(origin + "/v1beta/files/123", expect.objectContaining({ method: "DELETE" }));
    await expect(withGeminiFile("test", "https://custom.example", Buffer.from("test"), "video/mp4", async () => 0)).rejects.toThrow(
      "direct",
    );
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
