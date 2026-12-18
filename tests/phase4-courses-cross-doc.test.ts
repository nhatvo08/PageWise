import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  hybridRetrieveAcrossDocs,
  searchChunksFtsAcrossDocs,
} from "@/lib/ai/retrieval";
import { createFlashcard } from "@/features/flashcards/server";
import {
  createCourse,
  deleteCourse,
  findRelatedConceptsAcrossDocs,
  getCourseDetail,
  listCourses,
  setCourseDocuments,
  updateCourse,
} from "@/features/courses/server";

describe("Phase 4: Cross-Document Courses, Mastery Aggregation & Multi-Doc RAG", () => {
  let tmpDir: string;
  let docTextId: string;
  let docSlidesId: string;
  let docUnrelatedId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p4-courses-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc1 = await ingestDocument({
      buffer: Buffer.from(
        "# Deep Learning Textbook\n\n## Chapter 1: Gradient Descent\nStochastic gradient descent updates neural network weights iteratively along the negative loss gradient.\n\n## Chapter 2: Attention\nScaled dot-product attention computes query-key similarity weights.",
        "utf8"
      ),
      fileName: "dl_textbook.md",
    });
    const doc2 = await ingestDocument({
      buffer: Buffer.from(
        "# Lecture Slides Week 3\n\n## Slide 1: Adam Optimizer\nAdam combines momentum and adaptive learning rates on top of stochastic gradient descent for faster convergence.",
        "utf8"
      ),
      fileName: "week3_slides.md",
    });
    const doc3 = await ingestDocument({
      buffer: Buffer.from(
        "# World History Notes\n\n## Renaissance\nThe Renaissance began in Florence during the fourteenth century with renewed interest in classical antiquity.",
        "utf8"
      ),
      fileName: "history.md",
    });

    docTextId = doc1.id;
    docSlidesId = doc2.id;
    docUnrelatedId = doc3.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("supports Course CRUD, document role assignment, mastery aggregation, and preserves underlying documents on delete", () => {
    createFlashcard({
      documentId: docTextId,
      front: "What is SGD?",
      back: "Stochastic gradient descent",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Mục 1",
    });
    createFlashcard({
      documentId: docSlidesId,
      front: "What does Adam combine?",
      back: "Momentum + adaptive learning rates",
      cardType: "qa",
      unitIndex: 1,
      unitLabel: "Mục 1",
    });

    const created = createCourse({
      title: "CS229 Machine Learning",
      description: "Core ML textbook + lecture slides",
      color: "#2563eb",
      examDate: "2027-01-20",
      documentIds: [docTextId, docSlidesId],
    });

    expect(created.title).toBe("CS229 Machine Learning");
    expect(created.documents).toHaveLength(2);
    expect(created.mastery.totalFlashcardsCount).toBe(2);
    expect(created.mastery.dueFlashcardsCount).toBe(2);

    const updated = updateCourse(created.id, {
      title: "CS229 ML & Deep Learning",
    });
    expect(updated.title).toBe("CS229 ML & Deep Learning");

    const withRoles = setCourseDocuments(created.id, {
      documents: [
        { documentId: docTextId, role: "core", sortOrder: 0 },
        { documentId: docSlidesId, role: "slides", sortOrder: 1 },
      ],
    });
    expect(withRoles.documents.find((d) => d.id === docSlidesId)?.role).toBe(
      "slides"
    );

    const listed = listCourses();
    expect(listed).toHaveLength(1);
    expect(listed[0].documentCount).toBe(2);
    expect(listed[0].dueFlashcardsCount).toBe(2);

    deleteCourse(created.id);
    expect(listCourses()).toHaveLength(0);

    // Underlying documents must still exist in the library
    const db = getDb();
    const stillExists = db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.id, docTextId))
      .get();
    expect(stillExists?.id).toBe(docTextId);
  });

  it("retrieves diverse passages across course documents and prioritizes same-course peers in related concepts", async () => {
    const course = createCourse({
      title: "Deep Learning",
      description: "",
      color: "#7c3aed",
      documentIds: [docTextId, docSlidesId],
    });

    // FTS5 multi-document search matches both textbook and slides
    const ftsMulti = searchChunksFtsAcrossDocs(
      [docTextId, docSlidesId],
      "stochastic gradient descent",
      10
    );
    const ftsDocIds = new Set(ftsMulti.map((c) => c.documentId));
    expect(ftsDocIds.has(docTextId)).toBe(true);
    expect(ftsDocIds.has(docSlidesId)).toBe(true);

    // Hybrid cross-doc retrieval balances multiple source documents
    const hybrid = await hybridRetrieveAcrossDocs(
      [docTextId, docSlidesId, docUnrelatedId],
      "stochastic gradient descent Adam optimizer",
      6,
      { enableRerank: false }
    );
    expect(hybrid.length).toBeGreaterThanOrEqual(2);
    const hybridDocs = new Set(hybrid.map((c) => c.documentId));
    expect(hybridDocs.has(docTextId)).toBe(true);
    expect(hybridDocs.has(docSlidesId)).toBe(true);

    // Related concepts from docTextId should surface docSlidesId marked as inSameCourse=true
    createFlashcard({
      documentId: docSlidesId,
      front: "Adam optimizer",
      back: "Momentum + adaptive LR",
      cardType: "qa",
      unitIndex: 2,
      unitLabel: "Mục 2",
    });

    const related = await findRelatedConceptsAcrossDocs({
      documentId: docTextId,
      query: "stochastic gradient descent convergence",
      limit: 5,
    });
    expect(related.length).toBeGreaterThan(0);
    expect(related[0].documentId).toBe(docSlidesId);
    expect(related[0].inSameCourse).toBe(true);
    expect(related[0].snippet.length).toBeGreaterThan(10);

    // Sanity check detail still returns consistent state
    const detail = getCourseDetail(course.id);
    expect(detail.documents).toHaveLength(2);
  });
});
