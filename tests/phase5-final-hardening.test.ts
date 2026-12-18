import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  createCourse,
  getCourseDetail,
} from "@/features/courses/server";
import { GET as exportGET } from "@/app/api/export/route";
import { parseMermaidToTree } from "@/features/mindmap";
import { combineAbortSignals } from "@/lib/ai/abort";

describe("Phase 5 final hardening", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p5-final-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns 404 when APKG/TSV export names a missing document", async () => {
    for (const format of ["apkg", "anki"]) {
      const res = await exportGET(
        new Request(
          `http://localhost/api/export?format=${format}&documentId=doc_missing`
        )
      );
      expect(res.status).toBe(404);
    }
  });

  it("does not truncate course weak-spot counts to four per document", async () => {
    const sections = Array.from(
      { length: 5 },
      (_, i) =>
        `## Unit ${i + 1}\nConcept number ${i + 1} with enough detail to be indexed.`
    ).join("\n\n");
    const doc = await ingestDocument({
      buffer: Buffer.from(`# Course Book\n\n${sections}`, "utf8"),
      fileName: "weak-spots.md",
    });
    const course = createCourse({
      title: "Weak Spot Course",
      description: "",
      color: "#2563eb",
      documentIds: [doc.id],
    });
    const db = getDb();
    const now = Date.now();
    for (let unitIndex = 1; unitIndex <= 5; unitIndex++) {
      db.insert(schema.feynmanChecks)
        .values({
          id: `feyn_p5_${unitIndex}`,
          documentId: doc.id,
          noteId: null,
          unitIndex,
          unitLabel: `Unit ${unitIndex}`,
          score: 40,
          verdict: "Needs work",
          feedbackMarkdown: "Missing mechanism",
          createdAt: now,
        })
        .run();
    }

    const detail = getCourseDetail(course.id);
    expect(detail.mastery.weakSpotCount).toBe(5);
    expect(detail.mastery.weakSpotCount).toBeGreaterThan(4);
  });

  it("preserves trailing parentheses and recognizes Chương N in mindmap labels", () => {
    const flowchart = parseMermaidToTree(
      'flowchart TD\n  A["Hàm (biến)"] --> B["Chương 3: Đồ thị"]'
    );
    expect(flowchart?.label).toBe("Hàm (biến)");
    expect(flowchart?.children[0]?.label).toBe("Chương 3: Đồ thị");
    expect(flowchart?.children[0]?.unitIndex).toBe(3);

    const indented = parseMermaidToTree(
      "mindmap\n  Root\n    Hàm (biến)\n    Chương 2: Mảng"
    );
    expect(indented?.children.some((c) => c.label === "Hàm (biến)")).toBe(true);
    const chapterNode = indented?.children.find((c) =>
      c.label.startsWith("Chương 2")
    );
    expect(chapterNode?.unitIndex).toBe(2);
  });

  it("combines request abort signals with provider timeouts", () => {
    const controller = new AbortController();
    controller.abort();
    const combined = combineAbortSignals(controller.signal, 60_000);
    expect(combined.aborted).toBe(true);
  });
});
