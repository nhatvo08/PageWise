import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, getSqlite, resetDbForTests, schema } from "@/db";
import {
  DEFAULT_HIGHLIGHT_SEMANTICS,
  parseHighlightSemantics,
} from "@/contracts";
import {
  buildBatchCardsFromHighlights,
  buildClozeFromText,
  extractTermAndDefinition,
} from "@/lib/learning/highlight-to-card";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { compileHighlightsToNote } from "@/features/notes/server";
import {
  createManualQuiz,
  deleteQuiz,
  evaluateRubricCoverage,
  generateOfflineQuiz,
  gradeQuizAttempt,
  listQuizzes,
  submitSelfGradeAttempt,
  updateQuizQuestions,
} from "@/features/quiz/server";
import {
  generateDeterministicSummary,
  updateSummaryManually,
} from "@/features/mindmap/server";
import {
  createConceptEdge,
  createManualConcept,
  deleteConceptEdge,
  extractDeterministicConceptCandidates,
  listConceptEdgesForDocument,
} from "@/features/concepts/server";
import {
  buildStudySignalsContext,
  STUDY_SIGNALS_MAX_CHARS,
} from "@/lib/ai/study-signals-context";
import {
  buildStudySignalsTools,
  ensureChatPluginsRegistered,
} from "@/features/chat/server";
import { matchSlashCommand } from "@/features/chat";
import { unifiedOfflineSearch } from "@/lib/ai/retrieval";
import {
  aiToolRegistry,
  contextProviderRegistry,
  slashCommandRegistry,
} from "@/core";
import {
  findKeybindingConflicts,
  getEffectiveKeybindings,
} from "@/features/settings";
import { createInitialFsrsState } from "@/lib/learning/fsrs";

let tempDir = "";

function seedStudyDocument() {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const docId = "doc_study_core_1";

  db.insert(schema.documents)
    .values({
      id: docId,
      title: "Distributed Systems Fundamentals",
      author: "A. Researcher",
      fileType: "md",
      fileName: "distributed.md",
      filePath: "distributed.md",
      fileSize: 2048,
      totalUnits: 3,
      tocJson: JSON.stringify([
        { title: "1. Consistency Models", unitIndex: 1, level: 1 },
        { title: "2. Consensus Protocols", unitIndex: 2, level: 1 },
        { title: "3. Replication Patterns", unitIndex: 3, level: 1 },
      ]),
      renderedJson: "[]",
      createdAt: now,
      lastOpenedAt: now,
    })
    .run();

  const chunks = [
    {
      documentId: docId,
      chunkIndex: 0,
      unitIndex: 1,
      unitLabel: "Section 1",
      heading: "Consistency Models",
      content:
        "**Linearizability** is the strongest single-object consistency guarantee. Every operation appears to take effect atomically at some point between invocation and response.",
    },
    {
      documentId: docId,
      chunkIndex: 1,
      unitIndex: 2,
      unitLabel: "Section 2",
      heading: "Consensus Protocols",
      content:
        "**Raft** is a consensus algorithm designed for understandability. Raft decomposes consensus into **Leader Election** and **Log Replication**.",
    },
    {
      documentId: docId,
      chunkIndex: 2,
      unitIndex: 3,
      unitLabel: "Section 3",
      heading: "Replication Patterns",
      content:
        "**Quorum** requires R + W > N so every read overlaps with at least one replica holding the latest write. **Raft** also uses majority quorums.",
    },
  ];

  for (const ch of chunks) {
    const res = sqlite
      .prepare(
        `INSERT INTO document_chunks (document_id, chunk_index, unit_index, unit_label, heading, content)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(ch.documentId, ch.chunkIndex, ch.unitIndex, ch.unitLabel, ch.heading, ch.content);
    sqlite
      .prepare(
        `INSERT INTO document_chunks_fts (rowid, heading, content) VALUES (?, ?, ?)`
      )
      .run(res.lastInsertRowid, ch.heading, ch.content);
  }

  db.insert(schema.highlights)
    .values([
      {
        id: "hl_def_1",
        documentId: docId,
        color: "blue",
        selectedText:
          "Linearizability: the strongest single-object consistency guarantee where operations appear atomic.",
        note: "Core definition",
        unitIndex: 1,
        unitLabel: "Section 1",
        locatorJson: "{}",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "hl_conf_1",
        documentId: docId,
        color: "pink",
        selectedText: "Split-brain occurs when network partitions isolate two leaders.",
        note: "How does fencing token prevent stale leader writes?",
        unitIndex: 2,
        unitLabel: "Section 2",
        locatorJson: "{}",
        createdAt: now + 1,
        updatedAt: now + 1,
      },
      {
        id: "hl_exam_1",
        documentId: docId,
        color: "purple",
        selectedText: "Quorum formula: R + W > N guarantees overlapping read and write replicas.",
        note: "Must memorize for final exam",
        unitIndex: 3,
        unitLabel: "Section 3",
        locatorJson: "{}",
        createdAt: now + 2,
        updatedAt: now + 2,
      },
      {
        id: "hl_key_1",
        documentId: docId,
        color: "yellow",
        selectedText: "Raft decomposes consensus into Leader Election and Log Replication.",
        note: "",
        unitIndex: 2,
        unitLabel: "Section 2",
        locatorJson: "{}",
        createdAt: now + 3,
        updatedAt: now + 3,
      },
    ])
    .run();

  const fsrs = createInitialFsrsState(new Date(now));
  db.insert(schema.flashcards)
    .values([
      {
        id: "card_1",
        documentId: docId,
        highlightId: "hl_def_1",
        front: "{{c1::Linearizability}} is the strongest single-object consistency guarantee.",
        back: "Operations appear atomic between invocation and response.",
        cardType: "cloze",
        unitIndex: 1,
        unitLabel: "Section 1",
        ...fsrs,
        lapses: 3,
        isLeech: 1,
        createdAt: now,
      },
      {
        id: "card_2",
        documentId: docId,
        highlightId: "hl_exam_1",
        front: "What condition must R, W, and N satisfy for strict Quorum?",
        back: "R + W > N so every read intersects the latest write.",
        cardType: "qa",
        unitIndex: 3,
        unitLabel: "Section 3",
        ...fsrs,
        createdAt: now + 1,
      },
      {
        id: "card_3",
        documentId: docId,
        highlightId: null,
        front: "What are the two core subproblems of Raft consensus?",
        back: "Leader Election and Log Replication.",
        cardType: "qa",
        unitIndex: 2,
        unitLabel: "Section 2",
        ...fsrs,
        createdAt: now + 2,
      },
      {
        id: "card_4",
        documentId: docId,
        highlightId: null,
        front: "What is Eventual Consistency?",
        back: "Replicas converge to the same state if no new updates arrive.",
        cardType: "qa",
        unitIndex: 1,
        unitLabel: "Section 1",
        ...fsrs,
        createdAt: now + 3,
      },
    ])
    .run();

  const c1 = createManualConcept({
    documentId: docId,
    title: "Linearizability",
    shortDefinition: "Atomic real-time ordering of single-object operations.",
    unitIndex: 1,
  });
  const c2 = createManualConcept({
    documentId: docId,
    title: "Raft Consensus",
    shortDefinition: "Leader-based consensus protocol using majority quorums.",
    unitIndex: 2,
  });
  createConceptEdge({
    sourceConceptId: c1.id,
    targetConceptId: c2.id,
    relationType: "prerequisite",
    rationale: "Need consistency background before consensus.",
  });

  return { docId, c1, c2 };
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-study-core-"));
  process.env.PAGEWISE_DATA_DIR = tempDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PAGEWISE_DATA_DIR;
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Phase 1 — Highlight Semantics, 0-AI Capture & Highlight Note Compiler", () => {
  it("parses custom highlight semantics and keeps safe defaults", () => {
    const parsed = parseHighlightSemantics(
      JSON.stringify({ pink: { role: "confusion", labelVi: "Cần hỏi thầy" } })
    );
    expect(parsed.pink.labelVi).toBe("Cần hỏi thầy");
    expect(parsed.purple.role).toBe("exam_focus");
    expect(parsed.blue.role).toBe("definition");
  });

  it("extracts term/definition and creates cloze/batch cards with deduplication", () => {
    const ext = extractTermAndDefinition(
      "Tính khả tuyến tính (Linearizability) là mức nhất quán mạnh nhất cho một đối tượng."
    );
    expect(ext.matchedPattern).toBe(true);
    expect(ext.term).toContain("Tính khả tuyến tính");

    const cloze = buildClozeFromText(
      "Quorum: R + W > N guarantees overlapping replicas.",
      "",
      "en"
    );
    expect(cloze.cardType).toBe("cloze");
    expect(hasClozeSyntax(cloze.front)).toBe(true);

    const { cards, skippedDuplicates } = buildBatchCardsFromHighlights(
      [
        {
          id: "h1",
          color: "blue",
          selectedText: "Linearizability: atomic consistency guarantee.",
          note: "",
          unitIndex: 1,
          unitLabel: "Sec 1",
        },
        {
          id: "h2",
          color: "blue",
          selectedText: "Linearizability: atomic consistency guarantee.",
          note: "",
          unitIndex: 1,
          unitLabel: "Sec 1",
        },
        {
          id: "h3",
          color: "purple",
          selectedText: "Quorum requires R + W > N for overlap.",
          note: "",
          unitIndex: 3,
          unitLabel: "Sec 3",
        },
      ],
      DEFAULT_HIGHLIGHT_SEMANTICS,
      [],
      "en"
    );

    expect(cards.length).toBe(2);
    expect(skippedDuplicates).toBe(1);
    expect(cards[0].role).toBe("exam_focus");
  });

  it("compiles highlights to a Note deterministically by semantic_role and by unit", () => {
    const { docId } = seedStudyDocument();

    const byRole = compileHighlightsToNote({
      documentId: docId,
      groupBy: "semantic_role",
      locale: "vi",
      saveNote: true,
    });
    expect(byRole.highlightCount).toBe(4);
    expect(byRole.note?.sourceType).toBe("merged_highlights");
    expect(byRole.markdown).toContain("Chưa hiểu");
    expect(byRole.markdown).toContain("Trọng tâm thi");

    const byUnit = compileHighlightsToNote({
      documentId: docId,
      groupBy: "unit",
      locale: "en",
      saveNote: false,
    });
    expect(byUnit.note).toBeNull();
    expect(byUnit.markdown).toContain("1. Consistency Models");
    expect(byUnit.markdown).toContain("2. Consensus Protocols");
  });

  it("registers toggleSelfStudyFocus keybinding with zero conflicts", () => {
    const bindings = getEffectiveKeybindings({});
    expect(bindings.toggleSelfStudyFocus).toBe("Alt+Shift+F");
    expect(findKeybindingConflicts({})).toEqual([]);
  });
});

describe("Phase 2 — Offline Quiz, Manual Builder, Rubric Self-Grade & Deterministic Mindmap", () => {
  it("generates offline quiz, grades with Rubric Self-Grade, and logs Mastery evidence", async () => {
    const { docId } = seedStudyDocument();

    const quiz = generateOfflineQuiz({
      documentId: docId,
      scope: "book",
      sources: ["flashcards", "highlights", "concepts"],
      count: 6,
      quizType: "mixed",
      locale: "en",
    });

    expect(quiz.sourceType).toBe("deterministic");
    expect(quiz.questions.length).toBeGreaterThanOrEqual(4);
    const mcq = quiz.questions.find((q) => q.type === "mcq");
    const open = quiz.questions.find((q) => q.type === "open");
    expect(mcq?.options?.length).toBeGreaterThanOrEqual(2);
    expect(open).toBeDefined();

    const answers: Record<string, string> = {};
    for (const q of quiz.questions) {
      answers[q.id] = q.type === "mcq" ? q.correctAnswer : q.correctAnswer;
    }

    // No AI provider configured -> deterministic quiz open questions return self_grade_pending
    const attempt = await gradeQuizAttempt({
      quizId: quiz.id,
      answers,
      locale: "en",
    });
    const pendingOpen = attempt.results.find((r) => r.questionId === open!.id);
    expect(pendingOpen?.gradingStatus).toBe("self_grade_pending");
    expect(pendingOpen?.suggestedScore).toBe(1);

    const updated = submitSelfGradeAttempt({
      action: "submit_self_grade",
      quizId: quiz.id,
      attemptId: attempt.id,
      grades: { [open!.id]: 1 },
      locale: "en",
    });
    const gradedOpen = updated.results.find((r) => r.questionId === open!.id);
    expect(gradedOpen?.gradingStatus).toBe("graded");
    expect(gradedOpen?.score).toBe(1);

    const db = getDb();
    const evidenceRows = db.select().from(schema.learningEvidenceEvents).all();
    expect(evidenceRows.length).toBeGreaterThan(0);

    // Rubric diacritic-insensitive Vietnamese check
    const viRubric = evaluateRubricCoverage(
      "tinh kha tuyen tinh dam bao thao tac nguyen tu",
      "Tính khả tuyến tính đảm bảo mỗi thao tác diễn ra nguyên tử."
    );
    expect(viRubric.coverageScore).toBeGreaterThan(0.6);
  });

  it("supports Manual Quiz CRUD", () => {
    const { docId } = seedStudyDocument();
    const manual = createManualQuiz({
      documentId: docId,
      title: "Custom Self Check",
      scopeLabel: "Unit 1",
      questions: [
        {
          type: "mcq",
          question: "Which guarantees single-object atomic ordering?",
          options: ["Linearizability", "Eventual Consistency"],
          correctAnswer: "Linearizability",
          explanation: "Linearizability is real-time atomic.",
          unitIndex: 1,
          unitLabel: "Section 1",
        },
      ],
    });
    expect(manual.sourceType).toBe("manual");

    const updated = updateQuizQuestions({
      action: "update_manual",
      quizId: manual.id,
      title: "Custom Self Check v2",
      questions: manual.questions,
    });
    expect(updated.title).toBe("Custom Self Check v2");
    expect(listQuizzes(docId).some((q) => q.id === manual.id)).toBe(true);

    expect(deleteQuiz(manual.id).ok).toBe(true);
  });

  it("builds deterministic Mindmap/StudyGuide/Glossary/Cheatsheet and allows manual edit", () => {
    const { docId } = seedStudyDocument();

    for (const format of ["overview", "study_guide", "glossary", "cheatsheet"] as const) {
      const { summary } = generateDeterministicSummary({
        documentId: docId,
        scope: "book",
        format,
        unitIndex: 1,
        locale: "vi",
      });
      expect(summary.sourceType).toBe("deterministic");
      expect(summary.mermaidCode.trim().startsWith("mindmap")).toBe(true);
      expect(summary.summaryMarkdown.length).toBeGreaterThan(40);
    }

    const { summary } = generateDeterministicSummary({
      documentId: docId,
      scope: "book",
      format: "overview",
      unitIndex: 1,
      locale: "en",
    });

    const edited = updateSummaryManually({
      summaryId: summary.id,
      summaryMarkdown: "# Edited Outline\n- Custom point",
      mermaidCode: "mindmap\n  root((Custom Root))\n    Branch A",
    });
    expect(edited.sourceType).toBe("manual");
    expect(edited.summaryMarkdown).toContain("Custom point");
    expect(edited.mermaidCode).toContain("Branch A");
  });

  it("manages Concept Edges CRUD and deterministic concept candidates", () => {
    const { docId, c1, c2 } = seedStudyDocument();
    const edges = listConceptEdgesForDocument(docId);
    expect(edges.length).toBe(1);
    expect(edges[0].relationType).toBe("prerequisite");

    const edge2 = createConceptEdge({
      sourceConceptId: c1.id,
      targetConceptId: c2.id,
      relationType: "confusable",
      weight: 1.0,
      rationale: "Students mix consistency with consensus.",
    });
    expect(listConceptEdgesForDocument(docId).length).toBe(2);
    expect(deleteConceptEdge(edge2.id).ok).toBe(true);

    const candidates = extractDeterministicConceptCandidates(docId);
    expect(candidates.length).toBeGreaterThan(0);
  });
});

describe("Phase 2.3 & Phase 3 — Two-Way AI Flywheel & Unified Offline Search", () => {
  it("builds bounded Study Signals context, registers tools & slash commands", async () => {
    const { docId } = seedStudyDocument();
    ensureChatPluginsRegistered();

    const block = buildStudySignalsContext({
      documentId: docId,
      currentUnit: 2,
      locale: "vi",
      ignoreSetting: true,
    });
    expect(block.length).toBeGreaterThan(0);
    expect(block.length).toBeLessThanOrEqual(STUDY_SIGNALS_MAX_CHARS);
    expect(block).toContain("Split-brain");
    expect(block).toContain("Quorum");
    expect(block).toContain("Linearizability");

    expect(contextProviderRegistry.has("study-signals.context")).toBe(true);
    expect(aiToolRegistry.has("chat.study-signals-tools")).toBe(true);
    expect(slashCommandRegistry.has("confusions")).toBe(true);
    expect(slashCommandRegistry.has("exam-focus")).toBe(true);
    expect(slashCommandRegistry.has("deepen")).toBe(true);
    expect(matchSlashCommand("/confusions")?.cmd.id).toBe("confusions");

    const tools = buildStudySignalsTools({ documentId: docId, locale: "en" });
    expect(Object.keys(tools)).toEqual(
      expect.arrayContaining([
        "get_semantic_highlights",
        "get_study_signals",
        "get_concept_graph",
      ])
    );
  });

  it("runs Unified Offline Search across all 5 entities in < 50ms", () => {
    const { docId } = seedStudyDocument();
    compileHighlightsToNote({
      documentId: docId,
      groupBy: "semantic_role",
      locale: "en",
      saveNote: true,
    });

    const res = unifiedOfflineSearch({
      query: "Linearizability",
      limit: 20,
    });
    expect(res.elapsedMs).toBeLessThan(50);
    expect(res.hits.length).toBeGreaterThanOrEqual(4);
    expect(res.countsByType.chunk).toBeGreaterThanOrEqual(1);
    expect(res.countsByType.highlight).toBeGreaterThanOrEqual(1);
    expect(res.countsByType.note).toBeGreaterThanOrEqual(1);
    expect(res.countsByType.flashcard).toBeGreaterThanOrEqual(1);
    expect(res.countsByType.concept).toBeGreaterThanOrEqual(1);

    const confOnly = unifiedOfflineSearch({
      query: "",
      highlightRole: "confusion",
      entityTypes: ["highlight"],
    });
    expect(confOnly.hits.length).toBe(1);
    expect(confOnly.hits[0].meta?.highlightRole).toBe("confusion");
  });
});
