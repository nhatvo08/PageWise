import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  SLASH_COMMANDS,
  clampPopoverIndex,
  classifySlashPaletteGroup,
  computeNextPopoverIndex,
  filterAndRankSlashCommands,
  flattenGroupedPalette,
  groupSlashPaletteItems,
  hasInteractiveQuestionSkillToken,
} from "@/features/chat";
import {
  BUILTIN_SKILL_PRESETS,
  buildFullWorkspaceDomainTools,
  buildLearningMistakesTool,
  buildSlashCommandDirectivesBlock,
  classifyToolDomain,
  collectLearningMistakesSummary,
  inferIntentDomains,
  listChatSkills,
} from "@/features/chat/server";
import { prepareStreamHarness } from "@/features/chat/prepareStreamHarness";
import { resolveEffectiveSlashCommands } from "@/features/standalone-chat";
import { BUILTIN_SLASH_COMMAND_META } from "@/features/settings";
import { courseCommands } from "@/features/courses/course-commands";
import {
  listStarterPlaybookCards,
  playbooks,
  pluginManifestV2,
} from "@/features/chat-extensions";
import { listItems, saveItem } from "@/features/chat-extensions/server";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { parseProviderOptionsJson } from "@/lib/ai/provider-options";

describe("Comprehensive AI Chat Ecosystem: Skills, Playbooks, Palette & Keyboard Nav", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase1-chat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("seeds all 13 built-in skills cleanly without duplicate slugs and with valid presets", () => {
    expect(BUILTIN_SKILL_PRESETS).toHaveLength(13);

    const seeded = listChatSkills({ includeDisabled: true });
    expect(seeded).toHaveLength(13);

    const slugs = seeded.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(13);

    const requiredNewSlugs = [
      "socratic-coach",
      "problem-solver",
      "slide-deck-architect",
      "decision-architect",
      "writing-editor",
    ];
    for (const slug of requiredNewSlugs) {
      const skill = seeded.find((s) => s.slug === slug);
      expect(skill, `Missing built-in skill: ${slug}`).toBeDefined();
      expect(skill?.isBuiltIn).toBe(true);
      expect(skill?.enabled).toBe(true);
      expect(skill?.instructionsMarkdown.length).toBeGreaterThan(120);
      expect(skill?.toolPresets.workspaceTools).toBe(true);
    }

    const problemSolver = seeded.find((s) => s.slug === "problem-solver")!;
    expect(problemSolver.toolPresets.codeExecution).toBe(true);
    expect(problemSolver.instructionsMarkdown).toContain("run_workspace_python");

    const socratic = seeded.find((s) => s.slug === "socratic-coach")!;
    expect(socratic.instructionsMarkdown).toContain("get_learning_mistakes_summary");
    expect(socratic.instructionsMarkdown).toContain("ask_user_question");

    const decision = seeded.find((s) => s.slug === "decision-architect")!;
    expect(decision.instructionsMarkdown).toContain("ask_user_question");
    expect(decision.instructionsMarkdown).toContain("Pre-Mortem");
  });

  it("aggregates leech flashcards, missed quiz items, confusion highlights, and low-score Feynman checks by document, course, and workspace", async () => {
    const db = getDb();
    const now = Date.now();

    // Seed 2 documents and 1 course containing doc-1 only
    db.insert(schema.documents)
      .values([
        {
          id: "doc-1",
          title: "Linear Algebra Notes",
          fileType: "md",
          fileName: "la.md",
          filePath: "la.md",
          createdAt: now,
          lastOpenedAt: now,
        },
        {
          id: "doc-2",
          title: "Probability Theory",
          fileType: "md",
          fileName: "prob.md",
          filePath: "prob.md",
          createdAt: now,
          lastOpenedAt: now,
        },
      ])
      .run();

    db.insert(schema.courses)
      .values({
        id: "course-1",
        title: "Math Foundations",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.courseDocuments)
      .values({
        id: "cd-1",
        courseId: "course-1",
        documentId: "doc-1",
        addedAt: now,
      })
      .run();

    // 1. Flashcards: 1 leech on doc-1, 1 healthy on doc-1, 1 high-lapse on doc-2
    db.insert(schema.flashcards)
      .values([
        {
          id: "fc-leech-1",
          documentId: "doc-1",
          front: "What is an eigenvalue?",
          back: "A scalar lambda where Av = lambda v",
          unitIndex: 2,
          unitLabel: "Page 2",
          lapses: 4,
          isLeech: 1,
          isSuspended: 0,
          dueAt: now,
          createdAt: now,
        },
        {
          id: "fc-ok-1",
          documentId: "doc-1",
          front: "Identity matrix",
          back: "Diagonal ones",
          unitIndex: 1,
          lapses: 0,
          isLeech: 0,
          isSuspended: 0,
          dueAt: now,
          createdAt: now,
        },
        {
          id: "fc-lapse-2",
          documentId: "doc-2",
          front: "Bayes theorem formula",
          back: "P(A|B) = P(B|A)P(A)/P(B)",
          unitIndex: 3,
          lapses: 3,
          isLeech: 0,
          isSuspended: 0,
          dueAt: now,
          createdAt: now,
        },
      ])
      .run();

    // 2. Quizzes + attempts with missed questions
    db.insert(schema.quizzes)
      .values({
        id: "quiz-1",
        documentId: "doc-1",
        title: "Eigenvalues Quiz",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "Which matrix is always diagonalizable over R?",
            correctAnswer: "Real symmetric matrix",
            explanation: "Spectral theorem",
            unitIndex: 2,
            unitLabel: "Page 2",
          },
          {
            id: "q2",
            type: "mcq",
            question: "det(I) equals?",
            correctAnswer: "1",
            explanation: "Identity determinant is 1",
            unitIndex: 1,
            unitLabel: "Page 1",
          },
        ]),
        createdAt: now,
      })
      .run();

    db.insert(schema.quizAttempts)
      .values({
        id: "att-1",
        quizId: "quiz-1",
        answersJson: JSON.stringify({ q1: "Any invertible matrix", q2: "1" }),
        resultsJson: JSON.stringify([
          {
            questionId: "q1",
            isCorrect: false,
            score: 0,
            feedback: "Invertible does not imply diagonalizable.",
          },
          { questionId: "q2", isCorrect: true, score: 1, feedback: "Correct" },
        ]),
        score: 1,
        maxScore: 2,
        createdAt: now,
      })
      .run();

    // 3. Highlights: pink = confusion (default semantic), yellow = key_point
    db.insert(schema.highlights)
      .values([
        {
          id: "hl-conf-1",
          documentId: "doc-1",
          color: "pink",
          selectedText: "Null space dimension plus rank equals number of columns",
          note: "Why does Rank-Nullity hold for non-square matrices?",
          unitIndex: 4,
          unitLabel: "Page 4",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "hl-key-1",
          documentId: "doc-1",
          color: "yellow",
          selectedText: "Dot product definition",
          note: "",
          unitIndex: 1,
          unitLabel: "Page 1",
          createdAt: now,
          updatedAt: now,
        },
      ])
      .run();

    // 4. Feynman checks: 1 low (< 75) on doc-1, 1 high (>= 75) on doc-1, 1 low on doc-2
    db.insert(schema.feynmanChecks)
      .values([
        {
          id: "fey-low-1",
          documentId: "doc-1",
          unitIndex: 2,
          unitLabel: "Page 2",
          score: 58,
          verdict: "needs_work",
          feedbackMarkdown: "Confused determinant with trace.",
          createdAt: now,
        },
        {
          id: "fey-high-1",
          documentId: "doc-1",
          unitIndex: 1,
          unitLabel: "Page 1",
          score: 90,
          verdict: "strong",
          feedbackMarkdown: "Clear explanation.",
          createdAt: now,
        },
        {
          id: "fey-low-2",
          documentId: "doc-2",
          unitIndex: 3,
          unitLabel: "Page 3",
          score: 62,
          verdict: "needs_work",
          feedbackMarkdown: "Missed conditioning event.",
          createdAt: now,
        },
      ])
      .run();

    // Document scope (doc-1)
    const docSummary = collectLearningMistakesSummary({ documentId: "doc-1" });
    expect(docSummary.scope).toBe("document");
    expect(docSummary.counts).toEqual({
      leechFlashcards: 1,
      missedQuizQuestions: 1,
      confusionHighlights: 1,
      lowScoreFeynmanChecks: 1,
    });
    expect(docSummary.leechFlashcards[0].id).toBe("fc-leech-1");
    expect(docSummary.leechFlashcards[0].documentTitle).toBe("Linear Algebra Notes");
    expect(docSummary.missedQuizQuestions[0].questionId).toBe("q1");
    expect(docSummary.missedQuizQuestions[0].userAnswer).toBe("Any invertible matrix");
    expect(docSummary.confusionHighlights[0].id).toBe("hl-conf-1");
    expect(docSummary.lowScoreFeynmanChecks[0].score).toBe(58);

    // Course scope (course-1 has only doc-1)
    const courseSummary = collectLearningMistakesSummary({ courseId: "course-1" });
    expect(courseSummary.scope).toBe("course");
    expect(courseSummary.totalMistakeSignals).toBe(4);
    expect(courseSummary.leechFlashcards.every((c) => c.documentId === "doc-1")).toBe(true);

    // Workspace scope (includes both doc-1 and doc-2)
    const wsSummary = collectLearningMistakesSummary({});
    expect(wsSummary.scope).toBe("workspace");
    expect(wsSummary.counts.leechFlashcards).toBe(2);
    expect(wsSummary.counts.lowScoreFeynmanChecks).toBe(2);
    expect(wsSummary.totalMistakeSignals).toBe(6);

    // Tool execution + domain classification + intent inference
    const tools = buildLearningMistakesTool({ locale: "vi", courseId: "course-1" });
    expect(tools.get_learning_mistakes_summary).toBeDefined();
    const execRes = (await tools.get_learning_mistakes_summary.execute!(
      { limit: 10 },
      { toolCallId: "lm1", messages: [], context: {} }
    )) as { ok: boolean; totalMistakeSignals: number; summary: string };
    expect(execRes.ok).toBe(true);
    expect(execRes.totalMistakeSignals).toBe(4);
    expect(execRes.summary).toContain("4");

    const fullTools = buildFullWorkspaceDomainTools({
      locale: "en",
      courseId: "course-1",
      allowWrites: false,
    });
    expect(fullTools.get_learning_mistakes_summary).toBeDefined();
    expect(classifyToolDomain("get_learning_mistakes_summary")).toBe("study_fsrs");
    expect(
      inferIntentDomains({
        userRequest: "/review-mistakes các lỗi sai gần đây",
        surface: "standalone",
      })
    ).toContain("study_fsrs");
  });

  it("registers /verify, /review-mistakes, /explain-diagram, and /tldr across the intended surfaces and resolves directives", () => {
    const readerCommands = SLASH_COMMANDS.map((c) => c.command);
    expect(readerCommands).toEqual(
      expect.arrayContaining(["/verify", "/review-mistakes", "/explain-diagram", "/tldr"])
    );
    const explainDiagram = SLASH_COMMANDS.find((c) => c.command === "/explain-diagram");
    expect(explainDiagram?.overrideScope).toBe("unit");
    expect(explainDiagram?.capturePageIfPossible).toBe(true);

    const standaloneCommands = resolveEffectiveSlashCommands([], [], []).map(
      (c) => c.command
    );
    expect(standaloneCommands).toEqual(
      expect.arrayContaining(["/verify", "/review-mistakes", "/tldr"])
    );
    expect(standaloneCommands).not.toContain("/explain-diagram");

    const settingsMetaIds = BUILTIN_SLASH_COMMAND_META.map((c) => c.id);
    expect(settingsMetaIds).toEqual(
      expect.arrayContaining(["verify", "review-mistakes", "tldr"])
    );

    const courseCmds = courseCommands().map((c) => c.command);
    expect(courseCmds).toEqual(
      expect.arrayContaining(["/verify", "/review-mistakes", "/explain-diagram", "/tldr"])
    );

    // Verify directives and runtimePatch across all 3 surfaces
    for (const surface of ["standalone", "reader", "course"] as const) {
      const verifyRes = buildSlashCommandDirectivesBlock({
        userRequest: "/verify All primes > 2 are odd",
        locale: "en",
        surface,
      });
      expect(verifyRes.runtimePatch.webSearch).toBe(true);
      expect(verifyRes.requiresTools).toBe(true);
      expect(verifyRes.block).toContain("[ACTIVE COMMAND: /verify]");

      const mistakesRes = buildSlashCommandDirectivesBlock({
        userRequest: "/review-mistakes",
        locale: "vi",
        surface,
      });
      expect(mistakesRes.requiresTools).toBe(true);
      expect(mistakesRes.block).toContain("get_learning_mistakes_summary");

      const tldrRes = buildSlashCommandDirectivesBlock({
        userRequest: "/tldr Chapter 3",
        locale: "en",
        surface,
      });
      expect(tldrRes.block).toContain("30-second TL;DR");
    }

    // Effective slash commands include all 13 skills as slash triggers (with grill-me built-in)
    const skills = listChatSkills();
    const effective = resolveEffectiveSlashCommands([], [], skills);
    expect(effective.some((c) => c.command === "/socratic-coach")).toBe(true);
    expect(effective.some((c) => c.command === "/problem-solver")).toBe(true);
    expect(effective.some((c) => c.command === "/slide-deck-architect")).toBe(true);
    expect(effective.some((c) => c.command === "/decision-architect")).toBe(true);
    expect(effective.some((c) => c.command === "/writing-editor")).toBe(true);
  });

  it("auto-attaches ask_user_question in prepareStreamHarness for /socratic-coach and /decision-architect even with empty tools", () => {
    expect(hasInteractiveQuestionSkillToken("/grill-me Plan app")).toBe(true);
    expect(hasInteractiveQuestionSkillToken("/socratic-coach Explain backpropagation")).toBe(true);
    expect(hasInteractiveQuestionSkillToken("/decision-architect Postgres vs SQLite")).toBe(true);
    expect(hasInteractiveQuestionSkillToken("/tldr Summarize this")).toBe(false);

    const mockProvider: ResolvedProviderConfig = {
      id: "p1",
      name: "Test",
      providerType: "openai",
      baseUrl: "",
      model: "gpt-4o",
      embeddingModel: "",
      apiKey: "test-key",
      temperature: 0.7,
      maxTokens: 4096,
      options: parseProviderOptionsJson("{}"),
    };

    for (const req of ["/socratic-coach Quiz me", "/decision-architect Pick a stack"]) {
      const prepared = prepareStreamHarness({
        args: {
          model: {} as never,
          providerCfg: mockProvider,
          systemPrompt: "test",
          messages: [],
          tools: {},
          locale: "en",
          maxSteps: 4,
          sessionId: "sess-1",
          pauseOnDangerousTools: true,
          userRequest: req,
          surface: "standalone",
        } as never,
        effectiveRunId: "run-1",
        initialBudget: {
          contextWindow: 128000,
          systemTokens: 100,
          memoryTokens: 0,
          ragTokens: 0,
          historyTokens: 0,
          toolOutputTokens: 0,
          totalEstimatedTokens: 100,
          utilizationRatio: 0.01,
        },
        timelineParts: [],
        pendingPostFinishEvents: [],
        emitLiveEvent: () => {},
      });

      expect(prepared.hasTools).toBe(true);
      expect(prepared.harnessTools?.ask_user_question).toBeDefined();
    }
  });

  it("exposes 8 valid Starter Playbooks with distinct commands, categories, and persists cleanly via chat-extensions", () => {
    for (const locale of ["vi", "en"] as const) {
      const manifests = playbooks(locale);
      const cards = listStarterPlaybookCards(locale);

      expect(manifests).toHaveLength(8);
      expect(cards).toHaveLength(8);

      const manifestIds = new Set(manifests.map((m) => m.id));
      const cardIds = new Set(cards.map((c) => c.id));
      expect(manifestIds).toEqual(cardIds);
      expect(Array.from(manifestIds)).toEqual(
        expect.arrayContaining([
          "exam-sprint",
          "language-immersion",
          "vault-gardener",
          "research-critic",
          "literature-review",
          "python-data-lab",
          "product-spec-studio",
          "office-analyst",
        ])
      );

      // Validate every manifest against pluginManifestV2 and ensure unique command slugs
      const allCommandSlugs: string[] = [];
      for (const manifest of manifests) {
        expect(() => pluginManifestV2.parse(manifest)).not.toThrow();
        expect(manifest.skills.length).toBeGreaterThanOrEqual(1);
        expect(manifest.commands.length).toBeGreaterThanOrEqual(2);
        for (const cmd of manifest.commands) {
          allCommandSlugs.push(cmd.slug);
        }
      }
      expect(new Set(allCommandSlugs).size).toBe(allCommandSlugs.length);

      // Category breakdown matches specification
      const byCategory = {
        study: cards.filter((c) => c.category === "study").map((c) => c.id),
        research: cards.filter((c) => c.category === "research").map((c) => c.id),
        work: cards.filter((c) => c.category === "work").map((c) => c.id),
      };
      expect(byCategory.study.sort()).toEqual([
        "exam-sprint",
        "language-immersion",
        "vault-gardener",
      ]);
      expect(byCategory.research.sort()).toEqual([
        "literature-review",
        "python-data-lab",
        "research-critic",
      ]);
      expect(byCategory.work.sort()).toEqual([
        "office-analyst",
        "product-spec-studio",
      ]);

      // Verify exact commands on the 3 new playbooks
      const lang = manifests.find((m) => m.id === "language-immersion")!;
      expect(lang.commands.map((c) => c.slug)).toEqual([
        "vocab-cards",
        "grammar-breakdown",
        "shadow-practice",
      ]);
      const prod = manifests.find((m) => m.id === "product-spec-studio")!;
      expect(prod.commands.map((c) => c.slug)).toEqual(["prd", "adr", "test-matrix"]);
      const lit = manifests.find((m) => m.id === "literature-review")!;
      expect(lit.commands.map((c) => c.slug)).toEqual(["lit-matrix", "research-gaps"]);
    }

    // Persist one playbook into isolated SQLite via saveItem/listItems (exact API route path)
    const specManifest = playbooks("vi").find((m) => m.id === "product-spec-studio")!;
    const saved = saveItem("plugins", specManifest, true);
    expect(saved.id).toBe("product-spec-studio");
    const installed = listItems("plugins");
    expect(installed.some((p) => p.id === "product-spec-studio" && p.enabled)).toBe(true);
  });

  it("groups slash palette items into 5 visual groups, ranks slug prefix over description matches, and flattens 1-to-1", () => {
    const skills = listChatSkills();
    const effective = resolveEffectiveSlashCommands(
      [
        {
          id: "custom-daily",
          command: "/daily-standup",
          label: "Daily Standup",
          description: "Summarize yesterday and today",
          promptTemplate: "Write standup",
        },
      ],
      [],
      skills
    );

    const sampleWithLearning = [
      ...effective,
      ...SLASH_COMMANDS.filter((c) => c.command === "/explain-diagram" || c.command === "/confusions"),
    ];

    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/grill-me")!)).toBe("skills");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/socratic-coach")!)).toBe("skills");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/verify")!)).toBe("workflow");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/review-mistakes")!)).toBe("learning");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/explain-diagram")!)).toBe("learning");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/export")!)).toBe("tools");
    expect(classifySlashPaletteGroup(sampleWithLearning.find((c) => c.command === "/daily-standup")!)).toBe("custom");

    const groups = groupSlashPaletteItems(sampleWithLearning);
    expect(groups.map((g) => g.id)).toEqual([
      "skills",
      "workflow",
      "learning",
      "tools",
      "custom",
    ]);

    const flat = flattenGroupedPalette(groups);
    expect(flat).toEqual(groups.flatMap((g) => g.items));
    expect(flat).toHaveLength(sampleWithLearning.length);

    // Search by description (e.g. "Pyramid" matches slide-deck-architect descEn)
    const byDesc = filterAndRankSlashCommands({
      commands: sampleWithLearning,
      query: "pyramid",
      attachedCommands: [],
    });
    expect(byDesc.some((c) => c.command === "/slide-deck-architect")).toBe(true);

    // Prefix/exact slug match ranks above description-only matches
    const planSearch = filterAndRankSlashCommands({
      commands: sampleWithLearning,
      query: "plan",
      attachedCommands: [],
    });
    expect(planSearch[0]?.command).toBe("/plan");

    // Already attached commands are excluded from matches
    const excluded = filterAndRankSlashCommands({
      commands: sampleWithLearning,
      query: "",
      attachedCommands: ["/grill-me", "/verify"],
    });
    expect(excluded.some((c) => c.command === "/grill-me")).toBe(false);
    expect(excluded.some((c) => c.command === "/verify")).toBe(false);
  });

  it("handles popover keyboard navigation wrap, clamp, Home/End, and empty states safely", () => {
    // Clamp bounds
    expect(clampPopoverIndex(12, 3)).toBe(2);
    expect(clampPopoverIndex(-1, 5)).toBe(0);
    expect(clampPopoverIndex(4, 0)).toBe(0);
    expect(clampPopoverIndex(Number.NaN, 5)).toBe(0);

    // ArrowDown / ArrowUp wrap-around
    expect(computeNextPopoverIndex(0, 5, "ArrowDown")).toBe(1);
    expect(computeNextPopoverIndex(4, 5, "ArrowDown")).toBe(0);
    expect(computeNextPopoverIndex(0, 5, "ArrowUp")).toBe(4);
    expect(computeNextPopoverIndex(2, 5, "ArrowUp")).toBe(1);

    // Home / End
    expect(computeNextPopoverIndex(3, 5, "Home")).toBe(0);
    expect(computeNextPopoverIndex(1, 5, "End")).toBe(4);

    // Shrink after filtering: current index 10 when count drops to 2
    expect(computeNextPopoverIndex(10, 2, "ArrowDown")).toBe(0);
    expect(computeNextPopoverIndex(10, 2, "ArrowUp")).toBe(0);
    expect(computeNextPopoverIndex(0, 0, "ArrowDown")).toBe(0);
  });
});
