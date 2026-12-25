import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  approveWorkspaceAction,
  resolveRunApprovalDecision,
  saveRunCheckpoint,
} from "@/features/chat/server";
import {
  CourseCitationRegistry,
  buildCourseAgentTools,
  createCourse,
  createCourseChatSession,
  getCourseChatSession,
  getCourseDetail,
  listCourseStudioItems,
  saveCourseChatMessage,
  switchCourseActiveBranch,
  updateCourseChatSession,
} from "@/features/courses/server";

describe("Course Agent Harness: Citation Registry, Tools, Approvals & Branching", () => {
  let tmpDir: string;
  let docA: string;
  let docB: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-course-harness-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const a = await ingestDocument({
      buffer: Buffer.from(
        "# Algorithms Textbook\n\n## Unit 1: Dijkstra\nDijkstra algorithm finds shortest paths in graphs with non-negative edge weights using a priority queue.\n\n## Unit 2: Bellman-Ford\nBellman-Ford handles negative edge weights and detects negative cycles in O(VE) time.",
        "utf8"
      ),
      fileName: "algorithms_textbook.md",
    });
    const b = await ingestDocument({
      buffer: Buffer.from(
        "# Lecture Slides\n\n## Slide 1: Shortest Paths\nDijkstra is faster than Bellman-Ford on sparse graphs with positive weights, running in O((V+E) log V).",
        "utf8"
      ),
      fileName: "lecture_slides.md",
    });
    docA = a.id;
    docB = b.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("registers live citations across initial RAG and tool reads, finalizes and repairs out-of-range indices", () => {
    const registry = new CourseCitationRegistry([
      { id: docA, title: "Algorithms Textbook" },
      { id: docB, title: "Lecture Slides" },
    ]);

    const c1 = registry.register({
      documentId: docA,
      unitIndex: 1,
      unitLabel: "Mục 1",
      heading: "Dijkstra",
      content: "Dijkstra algorithm finds shortest paths with non-negative edge weights.",
      query: "Dijkstra",
    });
    const c2 = registry.register({
      documentId: docB,
      unitIndex: 1,
      unitLabel: "Slide 1",
      heading: "Shortest Paths",
      content: "Dijkstra is faster than Bellman-Ford on sparse graphs.",
      query: "Bellman-Ford",
    });
    // Out-of-scope doc is ignored
    const cInvalid = registry.register({
      documentId: "doc_not_in_course",
      unitIndex: 1,
      unitLabel: "Unit 1",
      content: "Irrelevant",
    });

    expect(c1?.index).toBe(1);
    expect(c2?.index).toBe(2);
    expect(cInvalid).toBeNull();
    expect(registry.size).toBe(2);

    const finalized = registry.finalizeForText("According to [2] and invalid [99], Dijkstra is fast.");
    expect(finalized.map((c) => c.index)).toEqual([2]);

    const repaired = registry.repairIndex(99, "Bellman-Ford sparse graphs");
    expect(repaired).toBe(2);
  });

  it("executes Course Agent tools respecting active scope and registers new citations", async () => {
    const course = createCourse({
      title: "Algorithms",
      description: "Graph algorithms",
      color: "#2563eb",
      documentIds: [docA, docB],
    });
    const detail = getCourseDetail(course.id);
    const registry = new CourseCitationRegistry(detail.documents);
    const tools = buildCourseAgentTools({
      course: detail,
      targetDocIds: [docA, docB],
      citationRegistry: registry,
      locale: "en",
      allowWrites: true,
    });

    const outlineTool = tools.list_course_sources_and_outlines as unknown as {
      execute: (args: Record<string, unknown>) => Promise<{ ok: boolean; sources: Array<{ documentId: string }> }>;
    };
    const outlineRes = await outlineTool.execute({});
    expect(outlineRes.ok).toBe(true);
    expect(outlineRes.sources).toHaveLength(2);

    const exactTool = tools.search_course_exact as unknown as {
      execute: (args: Record<string, unknown>) => Promise<{ ok: boolean; hits: Array<{ citationIndex: number }> }>;
    };
    const exactRes = await exactTool.execute({ query: "Bellman-Ford", maxHitsPerDoc: 3 });
    expect(exactRes.ok).toBe(true);
    expect(exactRes.hits.length).toBeGreaterThanOrEqual(1);
    expect(registry.size).toBeGreaterThanOrEqual(1);

    const readTool = tools.read_course_source_units as unknown as {
      execute: (args: Record<string, unknown>) => Promise<{ ok: boolean; units: Array<{ citationIndex: number }> }>;
    };
    const readRes = await readTool.execute({ documentId: docA, startUnit: 1, endUnit: 2 });
    expect(readRes.ok).toBe(true);
    expect(readRes.units.length).toBeGreaterThanOrEqual(1);

    const proposeStudio = tools.propose_course_studio_artifact as unknown as {
      execute: (args: Record<string, unknown>) => Promise<{ ok: boolean; __pwActionCard: { kind: string; courseId: string } }>;
    };
    const studioProp = await proposeStudio.execute({
      itemKind: "comparison",
      title: "Dijkstra vs Bellman-Ford",
      contentMarkdown: "Dijkstra handles positive weights [1] while Bellman-Ford handles negative weights.",
    });
    expect(studioProp.ok).toBe(true);
    expect(studioProp.__pwActionCard.kind).toBe("create_course_studio_item");
    expect(studioProp.__pwActionCard.courseId).toBe(course.id);
  });

  it("approves Course Studio & Flashcards Action Cards and run checkpoints on surface=course", () => {
    const course = createCourse({
      title: "Algorithms",
      description: "",
      color: "#2563eb",
      documentIds: [docA, docB],
    });
    const session = createCourseChatSession(course.id, {
      title: "Study session",
      mode: "standard",
      settings: { agenticTools: true },
    });

    const msgId = saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "assistant",
      content: "Here are your study proposals.",
      parts: [
        {
          type: "action-card",
          id: "card_studio_1",
          status: "pending",
          data: {
            kind: "create_course_studio_item",
            courseId: course.id,
            courseTitle: course.title,
            itemKind: "study_guide",
            title: "Shortest Paths Guide",
            contentMarkdown: "# Shortest Paths\nDijkstra and Bellman-Ford compared.",
            sourceDocIds: [docA, docB],
          },
        },
        {
          type: "action-card",
          id: "card_fc_1",
          status: "pending",
          data: {
            kind: "create_course_flashcards",
            courseId: course.id,
            courseTitle: course.title,
            cards: [
              {
                front: "What is Bellman-Ford's time complexity?",
                back: "O(VE)",
                cardType: "qa",
                documentId: docA,
                unitIndex: 2,
              },
            ],
          },
        },
        {
          type: "approval-prompt",
          id: "apr_course_1",
          runId: "run_course_1",
          status: "pending",
          approval: {
            id: "apr_course_1",
            toolCallId: "tc_1",
            toolName: "propose_delete_note",
            label: "Delete note",
            riskLevel: "dangerous",
            stepIndex: 1,
          },
        },
      ],
    });

    const studioRes = approveWorkspaceAction({
      messageId: msgId,
      cardId: "card_studio_1",
      locale: "en",
    });
    expect(studioRes.kind).toBe("create_course_studio_item");
    expect(listCourseStudioItems(course.id).some((i) => i.title === "Shortest Paths Guide")).toBe(true);

    const fcRes = approveWorkspaceAction({
      messageId: msgId,
      cardId: "card_fc_1",
      locale: "en",
    });
    expect(fcRes.kind).toBe("create_course_flashcards");
    const db = getDb();
    const cards = db.select().from(schema.flashcards).where(eq(schema.flashcards.documentId, docA)).all();
    expect(cards.length).toBe(1);

    saveRunCheckpoint({
      id: "run_course_1",
      sessionId: session.id,
      surface: "course",
      assistantMessageId: msgId,
      status: "paused_for_approval",
      stepIndex: 1,
      pendingApproval: {
        id: "apr_course_1",
        toolCallId: "tc_1",
        toolName: "propose_delete_note",
        label: "Delete note",
        riskLevel: "dangerous",
        stepIndex: 1,
      },
    });
    const resolved = resolveRunApprovalDecision({
      runId: "run_course_1",
      approvalId: "apr_course_1",
      decision: "approve_always",
    });
    expect(resolved?.checkpoint.status).toBe("completed");
    expect(resolved?.policy?.alwaysAllowTools).toContain("propose_delete_note");

    const updatedSession = getCourseChatSession(course.id, session.id);
    expect(updatedSession.settings?.alwaysAllowTools).toContain("propose_delete_note");
  });

  it("supports course chat message branching and session settings persistence", () => {
    const course = createCourse({
      title: "Algorithms",
      description: "",
      color: "#2563eb",
      documentIds: [docA],
    });
    const session = createCourseChatSession(course.id, {
      title: "Branch test",
      mode: "standard",
      providerId: "prov_1",
      settings: { reasoningEffort: "high", webSearch: true },
    });

    const u1 = saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "user",
      content: "Explain Dijkstra",
      parentMessageId: null,
    });
    const a1 = saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "assistant",
      content: "First explanation",
      parentMessageId: u1,
      branchIndex: 0,
      isActiveBranch: 0,
    });
    const a2 = saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "assistant",
      content: "Second regenerated explanation",
      parentMessageId: u1,
      branchIndex: 1,
      isActiveBranch: 1,
    });

    const detail2 = getCourseChatSession(course.id, session.id);
    expect(detail2.providerId).toBe("prov_1");
    expect(detail2.settings?.reasoningEffort).toBe("high");
    expect(detail2.messages.map((m) => m.content)).toEqual([
      "Explain Dijkstra",
      "Second regenerated explanation",
    ]);
    expect(detail2.messages[1].siblingIds).toEqual([a1, a2]);

    const switched = switchCourseActiveBranch(course.id, session.id, a1);
    expect(switched.messages.map((m) => m.content)).toEqual([
      "Explain Dijkstra",
      "First explanation",
    ]);

    const patched = updateCourseChatSession(course.id, session.id, {
      settings: { autoApproveSafeWrites: true },
    });
    expect(patched.settings?.webSearch).toBe(true);
    expect(patched.settings?.autoApproveSafeWrites).toBe(true);
  });

  it("proposes and applies course study plan status updates with in_progress", async () => {
    const course = createCourse({
      title: "Algorithms",
      description: "",
      color: "#2563eb",
      documentIds: [docA],
    });
    const db = getDb();
    db.update(schema.courses)
      .set({
        studyPlanJson: JSON.stringify({
          examDate: null,
          weights: {},
          generatedAt: Date.now(),
          ai: false,
          steps: [
            {
              id: "step_1",
              date: "2026-12-25",
              documentId: docA,
              unitIndex: 1,
              end: 1,
              status: "todo",
              goal: "Master Dijkstra",
              practice: "Review 5 cards",
            },
          ],
        }),
      })
      .where(eq(schema.courses.id, course.id))
      .run();

    const detail = getCourseDetail(course.id);
    const registry = new CourseCitationRegistry(detail.documents);
    const tools = buildCourseAgentTools({
      course: detail,
      targetDocIds: [docA],
      citationRegistry: registry,
      locale: "en",
      allowWrites: true,
    });

    const planTool = tools.propose_update_course_study_plan as unknown as {
      execute: (args: Record<string, unknown>) => Promise<{
        ok: boolean;
        __pwActionCard: { kind: string; status: string; stepId: string; courseId: string; courseTitle: string };
      }>;
    };
    const prop = await planTool.execute({
      stepId: "step_1",
      stepGoal: "Master Dijkstra",
      status: "in_progress",
    });
    expect(prop.ok).toBe(true);
    expect(prop.__pwActionCard.status).toBe("in_progress");

    const session = createCourseChatSession(course.id, { title: "Plan test", mode: "standard" });
    const msgId = saveCourseChatMessage({
      courseId: course.id,
      sessionId: session.id,
      role: "assistant",
      content: "Proposed plan update.",
      parts: [
        {
          type: "action-card",
          id: "card_plan_1",
          status: "pending",
          data: prop.__pwActionCard as never,
        },
      ],
    });

    const applied = approveWorkspaceAction({
      messageId: msgId,
      cardId: "card_plan_1",
      locale: "en",
    });
    expect(applied.kind).toBe("update_course_study_plan_step");

    const row = db
      .select({ studyPlanJson: schema.courses.studyPlanJson })
      .from(schema.courses)
      .where(eq(schema.courses.id, course.id))
      .get();
    const savedPlan = JSON.parse(row!.studyPlanJson!) as { steps: Array<{ id: string; status: string }> };
    expect(savedPlan.steps[0].status).toBe("in_progress");
  });
});
