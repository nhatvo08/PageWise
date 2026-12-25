import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { buildWorkspaceBridgeTools } from "@/features/chat/server";
import { buildCourseAgentTools } from "@/features/courses/course-agent-tools";
import { CourseCitationRegistry } from "@/features/courses/course-citation-registry";
import type { CourseDetail } from "@/features/courses/schemas";
import {
  buildCourseStudioCatalogBlock,
  listCourseStudioCatalog,
  readCourseStudioItemContent,
} from "@/lib/learning/course-studio-reader";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

function seedCourse(id: string, title: string) {
  const now = Date.now();
  getDb()
    .insert(schema.courses)
    .values({
      id,
      title,
      description: "",
      color: "#2563eb",
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

function seedStudioItem(opts: {
  id: string;
  courseId: string;
  kind: string;
  title: string;
  contentMarkdown?: string;
  payload?: Record<string, unknown>;
  citations?: Array<Record<string, unknown>>;
  isPinned?: number;
}) {
  const now = Date.now();
  getDb()
    .insert(schema.courseStudioItems)
    .values({
      id: opts.id,
      courseId: opts.courseId,
      kind: opts.kind,
      title: opts.title,
      contentMarkdown: opts.contentMarkdown ?? "",
      payloadJson: JSON.stringify(opts.payload ?? {}),
      sourceDocIdsJson: "[]",
      citationsJson: JSON.stringify(opts.citations ?? []),
      isPinned: opts.isPinned ?? 0,
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

describe("Course Studio reader and AI tools", () => {
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-studio-reader-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("extracts structured payloads (mindmap, edited slide_deck, data_table, audio, infographic)", () => {
    seedCourse("crs_1", "Machine Learning");

    seedStudioItem({
      id: "csi_mindmap",
      courseId: "crs_1",
      kind: "mindmap",
      title: "Optimization Map",
      contentMarkdown: "Key overview of gradient descent.",
      payload: { mermaidCode: "mindmap\n  root((GD))\n    SGD\n    Adam" },
    });

    seedStudioItem({
      id: "csi_slides",
      courseId: "crs_1",
      kind: "slide_deck",
      title: "Transformers Deck",
      contentMarkdown: "Old stale markdown",
      payload: {
        code: JSON.stringify({
          title: "Transformers Deck",
          slides: [
            {
              title: "Self-Attention",
              subtitle: "Scaled dot-product",
              bullets: ["Q, K, V projections", "Softmax weights"],
              notes: "Emphasize sqrt(d_k) scaling",
            },
          ],
        }),
      },
    });

    seedStudioItem({
      id: "csi_table",
      courseId: "crs_1",
      kind: "data_table",
      title: "Model Comparison",
      contentMarkdown: "Summary intro\n\n| old |",
      payload: {
        code: JSON.stringify({
          sheets: [
            {
              name: "Metrics",
              rows: [
                ["Model", "Accuracy"],
                ["ResNet", 92.5],
              ],
            },
          ],
        }),
      },
    });

    seedStudioItem({
      id: "csi_audio",
      courseId: "crs_1",
      kind: "audio",
      title: "Podcast Recap",
      contentMarkdown: "",
      payload: {
        summary: "Quick podcast recap",
        hosts: { a: "Minh", b: "Lan" },
        turns: [{ speaker: "A", text: "Welcome to ML recap", citationIndex: 1 }],
      },
    });

    seedStudioItem({
      id: "csi_infographic",
      courseId: "crs_1",
      kind: "infographic",
      title: "CNN Visual",
      contentMarkdown: "",
      payload: {
        code: "<svg><text>Convolution Layers</text><text>Pooling</text></svg>",
      },
    });

    const mindmap = readCourseStudioItemContent({ itemId: "csi_mindmap" });
    expect(mindmap?.content).toContain("```mermaid");
    expect(mindmap?.content).toContain("Adam");
    expect(mindmap?.content).toContain("Key overview of gradient descent.");

    const slides = readCourseStudioItemContent({ itemId: "csi_slides" });
    expect(slides?.content).toContain("## Slide 1: Self-Attention");
    expect(slides?.content).toContain("Emphasize sqrt(d_k) scaling");
    expect(slides?.content).not.toContain("Old stale markdown");

    const table = readCourseStudioItemContent({ itemId: "csi_table" });
    expect(table?.content).toContain("Summary intro");
    expect(table?.content).toContain("| ResNet | 92.5 |");

    const audio = readCourseStudioItemContent({ itemId: "csi_audio" });
    expect(audio?.content).toContain("**Minh**: Welcome to ML recap [1]");

    const info = readCourseStudioItemContent({ itemId: "csi_infographic" });
    expect(info?.content).toContain("Convolution Layers");
  });

  it("supports searching across courses, filtering by kind, and offset pagination", () => {
    seedCourse("crs_1", "Algorithms");
    seedCourse("crs_2", "Databases");

    const longBody = "A".repeat(1200) + " TARGET_END_MARKER";
    seedStudioItem({
      id: "csi_alg",
      courseId: "crs_1",
      kind: "study_guide",
      title: "Dynamic Programming Guide",
      contentMarkdown: longBody,
      isPinned: 1,
    });
    seedStudioItem({
      id: "csi_db",
      courseId: "crs_2",
      kind: "faq",
      title: "B-Tree Index FAQ",
      contentMarkdown: "Why B-Trees excel for disk-based range scans.",
    });

    const allHits = listCourseStudioCatalog({ query: "B-Tree" });
    expect(allHits).toHaveLength(1);
    expect(allHits[0].id).toBe("csi_db");
    expect(allHits[0].courseTitle).toBe("Databases");

    const kindHits = listCourseStudioCatalog({ kind: "study_guide" });
    expect(kindHits).toHaveLength(1);
    expect(kindHits[0].id).toBe("csi_alg");

    const page1 = readCourseStudioItemContent({
      itemId: "csi_alg",
      offset: 0,
      maxChars: 600,
    });
    expect(page1?.hasMore).toBe(true);
    expect(page1?.nextOffset).toBe(600);

    const page2 = readCourseStudioItemContent({
      itemId: "csi_alg",
      offset: page1!.nextOffset!,
      maxChars: 1000,
    });
    expect(page2?.hasMore).toBe(false);
    expect(page2?.content).toContain("TARGET_END_MARKER");

    const catalogBlock = buildCourseStudioCatalogBlock("crs_1", "vi");
    expect(catalogBlock).toContain("[itemId=csi_alg]");
    expect(catalogBlock).toContain("Dynamic Programming Guide");
  });

  it("wires list_and_read_course_studio and workspace bridge Studio tools end-to-end", async () => {
    seedCourse("crs_1", "Physics");
    seedStudioItem({
      id: "csi_phys",
      courseId: "crs_1",
      kind: "briefing",
      title: "Quantum Tunneling Briefing",
      contentMarkdown: "Wavefunction penetrates a potential barrier.",
      citations: [
        {
          index: 1,
          documentId: "doc_1",
          documentTitle: "Quantum Mechanics",
          unitIndex: 4,
          unitLabel: "Page 4",
          heading: "Tunneling",
        },
      ],
    });

    const bridge = buildWorkspaceBridgeTools({
      locale: "vi",
      allowLibrary: false,
      allowCourses: true,
      allowWrites: false,
    });

    const execCtx = {
      toolCallId: "t1",
      messages: [],
      abortSignal: new AbortController().signal,
      context: {},
    };
    const searchRes = (await bridge.search_course_studio_items.execute!(
      { query: "Tunneling", limit: 10 },
      execCtx
    )) as { ok: boolean; items: Array<{ id: string }> };
    expect(searchRes.ok).toBe(true);
    expect(searchRes.items[0]?.id).toBe("csi_phys");

    const readRes = (await bridge.read_course_studio_item.execute!(
      { itemId: "csi_phys" },
      execCtx
    )) as { ok: boolean; item: { content: string; citations: Array<{ documentTitle: string }> } };
    expect(readRes.ok).toBe(true);
    expect(readRes.item.content).toContain("potential barrier");
    expect(readRes.item.citations[0]?.documentTitle).toBe("Quantum Mechanics");

    const fakeCourse: CourseDetail = {
      id: "crs_1",
      title: "Physics",
      description: "",
      color: "#2563eb",
      examDate: null,
      notebookConfig: {
        persona: "tutor",
        customInstructions: "",
        responseLength: "balanced",
        strictGrounding: true,
      },
      documents: [],
      mastery: {
        overallScore: null,
        avgReadingProgress: 0,
        weakSpotCount: 0,
        dueFlashcardsCount: 0,
        totalFlashcardsCount: 0,
        weakSpots: [],
      },
      overview: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const courseTools = buildCourseAgentTools({
      course: fakeCourse,
      targetDocIds: [],
      citationRegistry: new CourseCitationRegistry([]),
      locale: "vi",
      allowWrites: false,
    });

    const courseRead = (await courseTools.list_and_read_course_studio.execute!(
      { query: "Quantum" },
      execCtx
    )) as { ok: boolean; items: Array<{ id: string }> };
    expect(courseRead.ok).toBe(true);
    expect(courseRead.items[0]?.id).toBe("csi_phys");
  });
});
