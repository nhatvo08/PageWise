import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  applyStreamEvent,
  chatRequestSchema,
  createStreamAccumulator,
  type WorkspaceUiAction,
} from "@/features/chat";
import {
  approveWorkspaceAction,
  buildStudyAgentTools,
  buildWorkspaceBridgeTools,
  type ChatMessagePart,
} from "@/features/chat/server";
import { buildWorkspaceAgentTools } from "@/features/standalone-chat/server";

type ExecTool = {
  execute: (args: Record<string, unknown>, ctx: Record<string, unknown>) => Promise<Record<string, unknown>>;
};

function runTool(tools: Record<string, unknown>, name: string, args: Record<string, unknown>) {
  const t = tools[name] as ExecTool | undefined;
  if (!t?.execute) throw new Error(`Tool ${name} missing`);
  return t.execute(args, {});
}

describe("Phase 3: Deep Workspace Agency Tools & Bi-Directional Studio Control", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase3-agency-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  function seedBaseWorkspace() {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc-1",
        title: "Deep Learning Foundations",
        author: "Ian",
        fileType: "md",
        fileName: "dl.md",
        filePath: "dl.md",
        totalUnits: 5,
        currentUnit: 2,
        readingProgress: 0.4,
        tocJson: JSON.stringify([{ title: "Backpropagation", unitIndex: 2, level: 1 }]),
        tagsJson: JSON.stringify(["ai"]),
        folder: "ML",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    db.insert(schema.documentChunks)
      .values({
        documentId: "doc-1",
        chunkIndex: 0,
        unitIndex: 2,
        unitLabel: "Page 2",
        heading: "Backpropagation",
        content: "Chain rule computes gradients efficiently through computational graphs.",
      })
      .run();

    db.insert(schema.chatSessions)
      .values({
        id: "sess-1",
        documentId: "doc-1",
        title: "Study Chat",
        mode: "standard",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return { db, now };
  }

  function storeProposalCard(
    messageId: string,
    cardId: string,
    cardData: Record<string, unknown>
  ) {
    const db = getDb();
    const parts: ChatMessagePart[] = [
      {
        type: "action-card",
        id: cardId,
        status: "pending",
        data: cardData as ChatMessagePart & { type: "action-card" } extends { data: infer D } ? D : never,
      },
    ];
    db.insert(schema.chatMessages)
      .values({
        id: messageId,
        sessionId: "sess-1",
        role: "assistant",
        content: "Proposal ready",
        partsJson: JSON.stringify(parts),
        createdAt: Date.now(),
      })
      .run();
  }

  it("inspects flashcards/FSRS, quizzes, summaries, mastery and approves study proposals atomically", async () => {
    const { db, now } = seedBaseWorkspace();

    db.insert(schema.flashcards)
      .values([
        {
          id: "fc-1",
          documentId: "doc-1",
          front: "What is backprop?",
          back: "Chain rule for gradients",
          unitIndex: 2,
          dueAt: now - 1000,
          isLeech: 1,
          isSuspended: 0,
          reps: 4,
          lapses: 3,
          createdAt: now,
        },
        {
          id: "fc-2",
          documentId: "doc-1",
          front: "What is Adam?",
          back: "Adaptive moment estimation",
          unitIndex: 3,
          dueAt: now + 86_400_000,
          isLeech: 0,
          isSuspended: 1,
          createdAt: now,
        },
      ])
      .run();

    db.insert(schema.flashcardReviews)
      .values({
        id: "rev-1",
        flashcardId: "fc-1",
        documentId: "doc-1",
        rating: "good",
        stateBefore: 0,
        stateAfter: 2,
        stabilityAfter: 3,
        difficultyAfter: 5,
        scheduledDays: 3,
        reviewedAt: now,
      })
      .run();

    db.insert(schema.quizzes)
      .values({
        id: "quiz-1",
        documentId: "doc-1",
        title: "Chapter 2 Quiz",
        scopeLabel: "Unit 2",
        questionsJson: JSON.stringify([
          { id: "q1", question: "Explain chain rule", unitIndex: 2 },
        ]),
        createdAt: now,
      })
      .run();

    db.insert(schema.quizAttempts)
      .values({
        id: "att-1",
        quizId: "quiz-1",
        answersJson: "{}",
        resultsJson: JSON.stringify([
          { questionId: "q1", isCorrect: false, feedback: "Missed partial derivative" },
        ]),
        score: 0,
        maxScore: 1,
        createdAt: now,
      })
      .run();

    db.insert(schema.feynmanChecks)
      .values({
        id: "feyn-1",
        documentId: "doc-1",
        unitIndex: 2,
        unitLabel: "Page 2",
        score: 55,
        verdict: "Needs clarity",
        feedbackMarkdown: "Clarify Jacobian",
        createdAt: now,
      })
      .run();

    const todayKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
    db.insert(schema.readingLogs)
      .values({
        id: "log-1",
        dateKey: todayKey,
        documentId: "doc-1",
        durationSeconds: 1800,
        unitsRead: 2,
        updatedAt: now,
      })
      .run();

    const tools = buildStudyAgentTools({
      documentId: "doc-1",
      totalUnits: 5,
      locale: "en",
      allowWrites: true,
    });

    const stats = await runTool(tools, "get_flashcard_stats", {});
    expect(stats).toMatchObject({
      total: 2,
      due: 1,
      leeches: 1,
      suspended: 1,
      recentAccuracyPct: 100,
    });

    const leechSearch = await runTool(tools, "search_flashcards", {
      filter: "leech",
    });
    expect((leechSearch.cards as Array<{ id: string }>).map((c) => c.id)).toEqual([
      "fc-1",
    ]);

    const quizzesRes = await runTool(tools, "list_quizzes_and_attempts", {});
    const qList = quizzesRes.quizzes as Array<{
      latestScore: string;
      missedQuestions: Array<{ question: string }>;
    }>;
    expect(qList[0]?.latestScore).toBe("0/1");
    expect(qList[0]?.missedQuestions[0]?.question).toBe("Explain chain rule");

    const progress = await runTool(tools, "get_study_progress_and_mastery", {});
    expect(progress.streakDays).toBeGreaterThanOrEqual(1);
    expect(progress.weakUnits).toEqual([2]);

    // Propose & approve flashcard update (suspend + edit)
    const updCardRes = await runTool(tools, "propose_update_flashcard", {
      flashcardId: "fc-1",
      front: "Define Backpropagation",
      isSuspended: true,
      buryHours: 12,
    });
    storeProposalCard(
      "msg-upd-fc",
      "card-upd-fc",
      updCardRes.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-upd-fc", cardId: "card-upd-fc" });
    const updatedFc = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, "fc-1"))
      .get();
    expect(updatedFc?.front).toBe("Define Backpropagation");
    expect(updatedFc?.isSuspended).toBe(1);
    expect(updatedFc?.buriedUntil).toBeGreaterThan(now);

    // Propose & approve quiz creation
    const quizProp = await runTool(tools, "propose_create_quiz", {
      title: "Remedial Backprop Quiz",
      questions: [
        {
          type: "mcq",
          question: "Which rule powers backprop?",
          options: ["Chain rule", "Product rule"],
          correctAnswer: "Chain rule",
          explanation: "Gradients compose via chain rule.",
          unitIndex: 2,
        },
        {
          type: "short_answer",
          question: "What is vanishing gradient?",
          correctAnswer: "Gradients shrink exponentially across layers.",
          explanation: "Small derivatives multiply together.",
          unitIndex: 2,
        },
      ],
    });
    storeProposalCard(
      "msg-quiz",
      "card-quiz",
      quizProp.__pwActionCard as Record<string, unknown>
    );
    const quizSaved = approveWorkspaceAction({
      messageId: "msg-quiz",
      cardId: "card-quiz",
    });
    expect(quizSaved.targetId).toBeTruthy();

    // Propose & approve summary + mindmap
    const sumProp = await runTool(tools, "propose_create_summary", {
      scopeLabel: "Unit 2",
      format: "cheatsheet",
      summaryMarkdown: "# Backprop\n- Chain rule",
      mermaidCode: "mindmap\n  root((Backprop))",
    });
    storeProposalCard(
      "msg-sum",
      "card-sum",
      sumProp.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-sum", cardId: "card-sum" });
    const sums = await runTool(tools, "read_document_summaries", {});
    expect((sums.summaries as unknown[]).length).toBe(1);
  });

  it("handles Studio UI control events, cross-workspace course/doc tools, and organization approvals", async () => {
    const { db, now } = seedBaseWorkspace();

    db.insert(schema.courses)
      .values({
        id: "course-1",
        title: "CS231n",
        description: "Vision & Deep Learning",
        examDate: "2026-12-30",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.highlights)
      .values({
        id: "hl-1",
        documentId: "doc-1",
        color: "yellow",
        selectedText: "Chain rule computes gradients",
        note: "old note",
        unitIndex: 2,
        unitLabel: "Page 2",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const bridge = buildWorkspaceBridgeTools({
      locale: "vi",
      currentDocumentId: "doc-1",
      allowLibrary: true,
      allowCourses: true,
      allowWrites: true,
      allowStudioUiControl: true,
    });

    // Studio UI action emitted and delivered via stream accumulator
    const uiRes = await runTool(bridge, "open_studio_tab", {
      tab: "flashcards",
      reason: "Review due cards",
    });
    const receivedActions: WorkspaceUiAction[] = [];
    const acc = createStreamAccumulator("a-1", []);
    applyStreamEvent(
      acc,
      { type: "ui-action", action: uiRes.__pwUiAction as WorkspaceUiAction },
      { onUiAction: (a) => receivedActions.push(a) }
    );
    expect(receivedActions).toEqual([
      { kind: "open_studio_tab", tab: "flashcards", reason: "Review due cards" },
    ]);

    // Document details inspection (TOC + unit read)
    const docInfo = await runTool(bridge, "inspect_document_details", {
      documentId: "doc-1",
      startUnit: 2,
    });
    expect((docInfo.outline as Array<{ title: string }>)[0]?.title).toBe(
      "Backpropagation"
    );
    expect((docInfo.units as Array<{ text: string }>)[0]?.text).toContain(
      "Chain rule"
    );

    // Highlight update, Document metadata, Learner profile, Course Studio item approvals
    const hlProp = await runTool(bridge, "propose_update_highlight", {
      highlightId: "hl-1",
      color: "green",
      note: "Updated core intuition",
    });
    storeProposalCard(
      "msg-hl",
      "card-hl",
      hlProp.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-hl", cardId: "card-hl" });
    expect(
      db.select().from(schema.highlights).where(eq(schema.highlights.id, "hl-1")).get()
    ).toMatchObject({ color: "green", note: "Updated core intuition" });

    const metaProp = await runTool(bridge, "propose_update_document_metadata", {
      folder: "Deep Learning",
      tags: ["ml", "backprop"],
    });
    storeProposalCard(
      "msg-meta",
      "card-meta",
      metaProp.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-meta", cardId: "card-meta" });
    expect(
      db.select().from(schema.documents).where(eq(schema.documents.id, "doc-1")).get()
    ).toMatchObject({ folder: "Deep Learning" });

    const profProp = await runTool(bridge, "propose_update_learner_profile", {
      dailyGoalMinutes: 45,
      learnerLevel: "advanced",
    });
    storeProposalCard(
      "msg-prof",
      "card-prof",
      profProp.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-prof", cardId: "card-prof" });
    expect(
      db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, "dailyGoalMinutes"))
        .get()?.value
    ).toBe("45");

    const csProp = await runTool(bridge, "propose_create_course_studio_item", {
      courseId: "course-1",
      itemKind: "study_guide",
      title: "Backprop Guide",
      contentMarkdown: "# Study Guide\nDetailed derivation.",
    });
    storeProposalCard(
      "msg-cs",
      "card-cs",
      csProp.__pwActionCard as Record<string, unknown>
    );
    approveWorkspaceAction({ messageId: "msg-cs", cardId: "card-cs" });
    const courseDetails = await runTool(bridge, "inspect_course_details", {
      courseId: "course-1",
    });
    expect((courseDetails.studioItems as Array<{ title: string }>)[0]?.title).toBe(
      "Backprop Guide"
    );
  });

  it("enforces granular permissions in standalone workspace tools and validates studioContext", () => {
    const readOnly = buildWorkspaceAgentTools({
      locale: "en",
      permissions: { library: true, notes: false, courses: false, proposeWrites: false },
    });
    expect(readOnly.search_flashcards).toBeDefined();
    expect(readOnly.inspect_document_details).toBeDefined();
    expect(readOnly.inspect_course_details).toBeUndefined();
    expect(readOnly.propose_create_quiz).toBeUndefined();
    expect(readOnly.propose_update_document_metadata).toBeUndefined();

    const parsed = chatRequestSchema.parse({
      documentId: "doc-1",
      sessionId: "sess-1",
      message: "Check my open note",
      studioContext: {
        activeTab: "notes",
        openNoteId: "note-1",
        openNoteTitle: "My Summary",
      },
    });
    expect(parsed.studioContext?.activeTab).toBe("notes");
  });
});
