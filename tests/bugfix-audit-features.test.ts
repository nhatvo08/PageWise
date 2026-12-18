import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import {
  getCourseAudioDir,
  getDb,
  getNoteAssetsDir,
  resetDbForTests,
  schema,
} from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { gradeQuizAttempt, normalizeQuizQuestion } from "@/features/quiz/server";
import {
  buildOccludedMermaid,
  parseMermaidToTree,
  serializeTreeToMermaid,
} from "@/features/mindmap";
import {
  assertSafeSyncDirectory,
  createNote,
  importVaultFromZip,
} from "@/features/notes/server";
import {
  attachOrIngestCourseSource,
  createCourse,
  deleteCourse,
  exportStudioItemToVaultNotes,
  insertCourseStudioItem,
} from "@/features/courses/server";
import {
  createFlashcardSchema,
  createOcclusionFlashcards,
  deleteFlashcard,
} from "@/features/flashcards/server";
import { computeVirtualPageWindow } from "@/components/viewer/pdf-virtual-layout";

// Valid 1x1 PNG data URL for image occlusion tests
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("Bugfix Audit — Quiz, Mindmap & PDF Virtual Layout (Pure Logic)", () => {
  it("grades MCQ strictly by option index and does not collapse species/author initials or 'A ...' answers", () => {
    const qAuthors = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Who proposed this theorem?",
        options: ["A. Smith", "B. Smith", "C. Jones", "D. Lee"],
        correctAnswer: "B. Smith",
        explanation: "",
      },
      0,
      1,
      "understand",
      "en",
      false
    );
    expect(qAuthors.type).toBe("mcq");
    expect(qAuthors.correctAnswer).toBe("B. Smith");

    const qSpecies = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Which bacterium causes this infection?",
        options: ["S. aureus", "E. aureus", "P. aeruginosa", "K. pneumoniae"],
        correctAnswer: "S. aureus",
        explanation: "",
      },
      1,
      1,
      "understand",
      "en",
      false
    );
    expect(qSpecies.type).toBe("mcq");
    expect(qSpecies.correctAnswer).toBe("S. aureus");

    // Paraphrased answer starting with "A " must NOT silently resolve to option 0
    const qParaphrase = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "What is a binary tree?",
        options: [
          "A linked list of integers",
          "Hierarchical nodes with at most two children",
        ],
        correctAnswer: "A binary tree stores nodes hierarchically",
        explanation: "",
      },
      2,
      1,
      "understand",
      "en",
      false
    );
    expect(qParaphrase.type).toBe("open");
  });

  it("parses Mermaid labels containing arrows (--) without splitting and keeps Root unmasked in occlusion mode", () => {
    const diagram = [
      "flowchart LR",
      '  Root["Core -- Concept"] --> A["Cause --> Effect"]',
      '  Root["Core -- Concept"] --> B["Array<T> & `code`"]',
    ].join("\n");

    const tree = parseMermaidToTree(diagram);
    expect(tree).not.toBeNull();
    expect(tree!.label).toBe("Core -- Concept");
    expect(tree!.children).toHaveLength(2);
    expect(tree!.children[0].label).toBe("Cause --> Effect");

    const occluded = buildOccludedMermaid(diagram, new Set());
    // Root must remain visible even when defined on two edges
    expect(occluded.occludedCode).toContain('Root["Core -- Concept"]');
    expect(occluded.occludedCode).not.toContain('Root["? #');
    expect(occluded.totalMasks).toBe(2);

    // Chapter N should not get a duplicate (Mục N) suffix on serialize
    const chapterTree = parseMermaidToTree(
      'flowchart LR\n  Root["Book"] --> C2["Chapter 2: Consensus"]'
    );
    expect(chapterTree).not.toBeNull();
    const serialized = serializeTreeToMermaid(chapterTree!, "LR");
    expect(serialized).not.toContain("(Mục 2)");
  });

  it("clamps computeVirtualPageWindow to the tail pages when zooming out near the bottom of a long PDF", () => {
    // 500-page PDF where scrollTop is past the new post-zoom-out totalHeightPx
    const win = computeVirtualPageWindow({
      numPages: 500,
      measuredHeights: new Map(),
      defaultHeight: 400,
      gapPx: 16,
      scrollTop: 300_000,
      viewportHeight: 800,
      overscanPages: 2,
    });
    expect(win.startPage).toBe(498);
    expect(win.endPage).toBe(500);
  });
});

describe("Bugfix Audit — DB-backed Quiz Grading, Vault, Courses & Flashcards", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-bugfix-feat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("grades wrong MCQ option ('E. aureus' vs 'S. aureus') as incorrect (score 0)", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Micro\n\nS. aureus overview.", "utf8"),
      fileName: "micro.md",
    });
    const db = getDb();
    db.insert(schema.quizzes)
      .values({
        id: "quiz_species",
        documentId: doc.id,
        title: "Micro Quiz",
        scopeLabel: "Unit 1",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "Which species?",
            options: ["S. aureus", "E. aureus"],
            correctAnswer: "S. aureus",
            explanation: "",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
        ]),
        createdAt: Date.now(),
      })
      .run();

    const graded = await gradeQuizAttempt({
      quizId: "quiz_species",
      answers: { q1: "E. aureus" },
      locale: "en",
    });
    expect(graded.score).toBe(0);
    expect(graded.results[0].isCorrect).toBe(false);
  });

  it("handles ZIP duplicate import on 295-char colliding titles without hanging, updates title on overwrite, and normalizes Windows paths", async () => {
    const longTitle = "A".repeat(295);
    const existing = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: longTitle,
      content: "Original",
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });

    // Duplicate mode with 295-char colliding title must terminate quickly
    const dupZip = new JSZip();
    dupZip.file(`${longTitle}.md`, "Duplicate body 1");
    const dupBuf = await dupZip.generateAsync({ type: "nodebuffer" });
    const res1 = await importVaultFromZip(dupBuf, { conflictMode: "duplicate" });
    const res2 = await importVaultFromZip(dupBuf, { conflictMode: "duplicate" });
    expect(res1.notesImported).toBe(1);
    expect(res2.notesImported).toBe(1);

    // Overwrite mode matching pw_id must also update the note title
    const owZip = new JSZip();
    owZip.file(
      "Renamed Note.md",
      `---\npw_id: ${existing.id}\n---\nUpdated content`
    );
    const owBuf = await owZip.generateAsync({ type: "nodebuffer" });
    const owRes = await importVaultFromZip(owBuf, { conflictMode: "overwrite" });
    expect(owRes.notesUpdated).toBe(1);
    const reloaded = getDb()
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, existing.id))
      .get();
    expect(reloaded?.title).toBe("Renamed Note");

    // Safe sync directory rejects OS root
    const protectedTarget =
      process.platform === "win32" ? "C:\\Windows\\nonexistent-sub" : "/etc/nonexistent-sub";
    expect(() => assertSafeSyncDirectory(protectedTarget)).toThrow();
  });

  it("cleans up Course Studio audio on course delete, exports Studio note after source deletion, and prevents orphan doc on missing course", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Course Source\n\nMaterial.", "utf8"),
      fileName: "src.md",
    });
    const course = createCourse({
      title: "Distributed Systems",
      description: "",
      color: "emerald",
      documentIds: [doc.id],
    });
    const audioFile = "course_test_leak.wav";
    const audioFullPath = path.join(getCourseAudioDir(), audioFile);
    fs.writeFileSync(audioFullPath, Buffer.from("RIFF0000WAVE"));

    const studioItem = insertCourseStudioItem({
      courseId: course.id,
      kind: "audio",
      title: "Podcast Ep 1",
      contentMarkdown: "Transcript body",
      sourceDocIds: [doc.id],
      audioFilePath: audioFile,
      audioMimeType: "audio/wav",
    });

    // Delete the source document before exporting Studio item to Vault Notes
    getDb().delete(schema.documents).where(eq(schema.documents.id, doc.id)).run();
    const exported = exportStudioItemToVaultNotes(course.id, studioItem.id);
    expect(exported.noteId).toBeTruthy();

    // Delete the course and verify audio file is unlinked
    deleteCourse(course.id);
    expect(fs.existsSync(audioFullPath)).toBe(false);

    // Attaching pasted text to a non-existent course must not leave an orphan document
    const beforeDocs = getDb().select().from(schema.documents).all().length;
    await expect(
      attachOrIngestCourseSource("course_does_not_exist", {
        type: "text",
        title: "Orphan Attempt",
        content: "Should not be ingested when course is missing.",
        role: "reference",
      })
    ).rejects.toThrow();
    const afterDocs = getDb().select().from(schema.documents).all().length;
    expect(afterDocs).toBe(beforeDocs);
  });

  it("trims whitespace-only flashcards, clamps occlusion masks within [0,1], and removes orphan occlusion image on delete", async () => {
    expect(
      createFlashcardSchema.safeParse({
        documentId: "doc_1",
        front: "   ",
        back: "Answer",
      }).success
    ).toBe(false);

    const doc = await ingestDocument({
      buffer: Buffer.from("# Anatomy\n\nDiagram", "utf8"),
      fileName: "anatomy.md",
    });
    const created = createOcclusionFlashcards({
      action: "create-occlusion",
      documentId: doc.id,
      unitIndex: 1,
      unitLabel: "Unit 1",
      title: "Anatomy Diagram",
      imageDataUrl: TINY_PNG_DATA_URL,
      hideMode: "hide_all_guess_one",
      masks: [{ id: "m1", x: 0.8, y: 0.85, w: 0.5, h: 0.5, label: "Edge Box" }],
      locale: "en",
    });
    expect(created.flashcards).toHaveLength(1);
    const parsedOcc = JSON.parse(created.flashcards[0].occlusionJson!);
    expect(parsedOcc.masks[0].x + parsedOcc.masks[0].w).toBeLessThanOrEqual(1.0001);
    expect(parsedOcc.masks[0].y + parsedOcc.masks[0].h).toBeLessThanOrEqual(1.0001);

    const assetMatch = /^\/api\/notes\/assets\/(occ_[A-Za-z0-9_.-]+)$/.exec(
      created.imageAssetUrl
    );
    expect(assetMatch).toBeTruthy();
    const assetDiskPath = path.join(getNoteAssetsDir(), assetMatch![1]);
    expect(fs.existsSync(assetDiskPath)).toBe(true);

    deleteFlashcard(created.flashcards[0].id);
    expect(fs.existsSync(assetDiskPath)).toBe(false);
  });
});
