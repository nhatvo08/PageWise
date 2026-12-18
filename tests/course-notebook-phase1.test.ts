import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  attachOrIngestCourseSource,
  createCourse,
  createCourseChatSession,
  createCourseStudioNote,
  deleteCourse,
  deleteCourseChatSession,
  deleteCourseStudioItem,
  getCourseChatSession,
  getSourcePassagePreview,
  listCourseChatSessions,
  listCourses,
  listCourseStudioItems,
  saveCourseChatMessage,
  setCourseDocuments,
  updateCourseChatSession,
  updateCourseStudioItem,
} from "@/features/courses/server";

describe("Course Notebook Phase 1: Sessions, Sources & Studio Notes", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-nb-p1-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Operating Systems\n\n## Chapter 1: Virtual Memory\nPaging divides virtual memory into fixed-size pages mapped to physical frames via page tables.\n\n## Chapter 2: Scheduling\nRound-robin scheduling assigns a fixed time quantum to every runnable process.",
        "utf8"
      ),
      fileName: "os_book.md",
    });
    docId = doc.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("persists multi-session course chat with citations, auto-titling, and cascade delete", () => {
    const course = createCourse({
      title: "Operating Systems",
      description: "Core OS concepts",
      color: "#2563eb",
      documentIds: [docId],
    });

    const session = createCourseChatSession(course.id, {
      title: "New Chat",
      mode: "standard",
      selectedDocIds: [docId],
    });
    expect(session.messages).toHaveLength(0);

    saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "user",
      content: "How does paging work in virtual memory?",
      autoTitleFromUserText: "How does paging work in virtual memory?",
    });

    saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "assistant",
      content: "Paging maps virtual pages to physical frames [1].",
      citations: [
        {
          index: 1,
          documentId: docId,
          documentTitle: "Operating Systems",
          unitIndex: 1,
          unitLabel: "Mục 1",
          heading: "Chapter 1: Virtual Memory",
          snippet: "Paging divides virtual memory into fixed-size pages",
        },
      ],
    });

    const loaded = getCourseChatSession(course.id, session.id);
    expect(loaded.title).toBe("How does paging work in virtual memory?");
    expect(loaded.messages).toHaveLength(2);
    expect(loaded.messages[1].citations).toHaveLength(1);
    expect(loaded.messages[1].citations?.[0].index).toBe(1);

    const updated = updateCourseChatSession(course.id, session.id, {
      mode: "socratic",
      title: "Virtual Memory Deep Dive",
    });
    expect(updated.mode).toBe("socratic");
    expect(updated.title).toBe("Virtual Memory Deep Dive");

    expect(listCourseChatSessions(course.id)).toHaveLength(1);

    deleteCourseChatSession(course.id, session.id);
    expect(listCourseChatSessions(course.id)).toHaveLength(0);

    // Create another session and verify cascade delete on deleteCourse
    const s2 = createCourseChatSession(course.id, {
      title: "Cascade test",
      mode: "exam",
    });
    saveCourseChatMessage({
      courseId: course.id,
      sessionId: s2.id,
      role: "user",
      content: "Test",
    });

    deleteCourse(course.id);
    const db = getDb();
    const leftover = db
      .select()
      .from(schema.courseChatSessions)
      .where(eq(schema.courseChatSessions.courseId, course.id))
      .all();
    expect(leftover).toHaveLength(0);
  });

  it("supports direct pasted-text source ingestion, passage preview, and preserves cached source guides", async () => {
    const course = createCourse({
      title: "OS Notebook",
      description: "",
      color: "#059669",
      documentIds: [docId],
    });

    // Attach pasted text source
    const res = await attachOrIngestCourseSource(course.id, {
      type: "text",
      title: "Week 5 Deadlock Notes",
      content:
        "Deadlock requires four Coffman conditions: mutual exclusion, hold and wait, no preemption, and circular wait.",
      role: "reference",
    });
    expect(res.course.documents).toHaveLength(2);

    const preview = getSourcePassagePreview({
      courseId: course.id,
      documentId: res.documentId,
      unitIndex: 1,
      query: "Coffman conditions",
    });
    expect(preview.documentTitle).toContain("Week 5 Deadlock Notes");
    expect(preview.content).toContain("mutual exclusion");
    expect(preview.highlightSnippet).toContain("Coffman");

    // Seed a cached source guide and verify setCourseDocuments preserves it
    const db = getDb();
    db.update(schema.courseDocuments)
      .set({
        guideJson: JSON.stringify({
          summary: "Cached guide",
          keyTopics: ["Deadlock"],
          keyQuestions: ["What are the 4 Coffman conditions?"],
          updatedAt: Date.now(),
        }),
        guideUpdatedAt: Date.now(),
      })
      .where(eq(schema.courseDocuments.documentId, res.documentId))
      .run();

    const updated = setCourseDocuments(course.id, {
      documents: [
        { documentId: docId, role: "core", sortOrder: 0 },
        { documentId: res.documentId, role: "slides", sortOrder: 1 },
      ],
    });
    const pastedDoc = updated.documents.find((d) => d.id === res.documentId);
    expect(pastedDoc?.role).toBe("slides");
    expect(pastedDoc?.hasGuide).toBe(true);
  });

  it("supports Studio note CRUD, pinning order, and studioCount on course list", () => {
    const course = createCourse({
      title: "Studio Course",
      description: "",
      color: "#7c3aed",
      documentIds: [docId],
    });

    const n1 = createCourseStudioNote(course.id, {
      title: "First Note",
      contentMarkdown: "Key points on paging",
      sourceDocIds: [docId],
      citations: [],
      isPinned: false,
    });
    const n2 = createCourseStudioNote(course.id, {
      title: "Pinned Summary",
      contentMarkdown: "Important synthesis [1]",
      sourceDocIds: [docId],
      citations: [],
      isPinned: true,
    });

    const items = listCourseStudioItems(course.id);
    expect(items).toHaveLength(2);
    expect(items[0].id).toBe(n2.id); // Pinned first

    const edited = updateCourseStudioItem(course.id, n1.id, {
      title: "Updated First Note",
      isPinned: true,
    });
    expect(edited.title).toBe("Updated First Note");
    expect(edited.isPinned).toBe(true);

    const coursesList = listCourses();
    expect(coursesList[0].studioCount).toBe(2);

    deleteCourseStudioItem(course.id, n2.id);
    expect(listCourseStudioItems(course.id)).toHaveLength(1);
  });
});
