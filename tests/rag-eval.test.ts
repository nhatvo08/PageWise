import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { evaluateRagCases } from "./evals/rag-eval";

let root: string;
const previous = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  resetDbForTests();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "pw-test-"));
  process.env.PAGEWISE_DATA_DIR = root;
  getSqlite();
});
afterEach(() => {
  resetDbForTests();
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
  fs.rmSync(root, { recursive: true, force: true });
});

it("distinguishes verbatim anchors from correct units across 14 retrieval cases", async () => {
  const lessons = [
    "Động năng phụ thuộc vào khối lượng và vận tốc của vật.",
    "Quang hợp chuyển ánh sáng thành năng lượng hóa học.",
    "Mitochondria generate ATP during cellular respiration.",
    "Velocity is the speed and direction of a moving object.",
    "OCR n0ise disrupts the printed label on this scanned diagram.",
    "Memory consolidation occurs during sleep cycles.",
    "Memory allocation reserves heap storage for objects.",
    "Replication copies database records across multiple servers.",
    "Replication of DNA requires polymerase enzymes.",
    "Bộ nhớ đệm lưu kết quả truy vấn thường xuyên.",
    "Photosynthesis uses chlorophyll to absorb sunlight.",
    "An automobile transports passengers along paved roads.",
  ];
  const doc = await ingestDocument({
    fileName: "lessons.md",
    buffer: Buffer.from("# Handbook\n\n" + lessons.map((s, i) => "## Lesson " + i + "\n\n" + s).join("\n\n")),
  });
  const rows = getSqlite().prepare("SELECT content, unit_index FROM document_chunks WHERE document_id = ?")
    .all(doc.id) as { content: string; unit_index: number }[];
  const units = lessons.map(s => rows.find(row => row.content.includes(s))!.unit_index);
  expect(new Set(units).size).toBe(lessons.length);
  const queries = ["dong nang van toc", "quang hop", "mitochondria ATP", "speed direction",
    "scanned diagram n0ise", "memory consolidation sleep", "memory heap allocation",
    "database replication servers", "DNA polymerase replication", "bo nho dem",
    "chlorophyll sunlight", "car passengers roads", "heap storage", "xylophonium"];
  const summary = evaluateRagCases(queries.map((query, i) => ({
    id: String(i), documentId: doc.id, query,
    expectedUnitIndexes: i === 13 ? [] : [units[i === 12 ? 5 : i]],
  })));
  expect(summary.totalCases).toBe(14);
  expect(summary.perCase.slice(0, 12).filter(c => c.groundedAnchorHit).map(c => c.id))
    .toEqual(queries.slice(0, 12).map((_, i) => String(i)));
  expect(summary.perCase[12]).toMatchObject({ anchorExists: true, groundedAnchorHit: false });
  expect(summary.perCase[13]).toMatchObject({ topUnits: [], anchorExists: false, groundedAnchorHit: false });
  expect(summary.anchorExistsRate).toBeGreaterThan(summary.groundedAnchorHitRate);
});
