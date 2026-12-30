import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ModelMessage, ToolSet } from "ai";
import { getDb, resetDbForTests, schema } from "@/db";
import { evaluateToolPermission, resolveToolRiskLevel } from "@/core";
import {
  buildDiscoverWorkspaceToolsTool,
  buildFullWorkspaceDomainTools,
  createHarnessLoopController,
  executeApprovedCheckpointTool,
  filterSafeSubAgentTools,
  filterToolsByDisabledDomains,
  inferIntentDomains,
  repairStudioCall,
  resolveInitialActiveToolNames,
  resolveRunApprovalDecision,
  saveRunCheckpoint,
} from "@/features/chat/server";

type ExecTool = { execute: (input: Record<string, unknown>, opts?: unknown) => Promise<Record<string, unknown>> };

describe("Workspace Agent Harness Ecosystem (100% Workspace)", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;
  let docId: string;
  let sessionId: string;

  beforeEach(() => {
    prevDataDir = process.env.PAGEWISE_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-harness-ws-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const db = getDb();
    const now = Date.now();
    docId = "doc_harness_1";
    db.insert(schema.documents)
      .values({
        id: docId,
        title: "Linear Algebra Notes",
        author: "Prof. Strang",
        fileName: "linear.md",
        fileType: "markdown",
        filePath: "linear.md",
        totalUnits: 3,
        tocJson: JSON.stringify([
          { id: "t1", title: "Vectors and Spaces", unitIndex: 1, level: 1 },
          { id: "t2", title: "Eigenvalues", unitIndex: 2, level: 1 },
        ]),
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    sessionId = "sess_harness_1";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Harness Test Session",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("dynamically routes intent domains and activates tools mid-run via discover_workspace_tools", async () => {
    const allTools = buildFullWorkspaceDomainTools({
      locale: "en",
      documentId: docId,
      allowWrites: true,
    });

    const domains = inferIntentDomains({
      userRequest: "Check my concept mastery and build a study session",
      surface: "standalone",
    });
    expect(domains).toContain("concepts_mastery");
    expect(domains).toContain("dashboard_sessions");

    const initialActive = resolveInitialActiveToolNames({
      allTools: { ...allTools, discover_workspace_tools: {} as ToolSet[string] },
      activatedDomains: ["documents"],
      maxInitial: 12,
    });
    const controller = createHarnessLoopController({
      hasTools: true,
      maxSteps: 8,
      locale: "en",
      initialActiveTools: initialActive,
      initialActivatedDomains: ["documents"],
    });

    const discover = buildDiscoverWorkspaceToolsTool({
      allTools,
      locale: "en",
      onActivate: (names, doms) => controller.activateTools(names, doms),
    });
    const res = await (discover.discover_workspace_tools as unknown as ExecTool).execute({
      domains: ["courses", "settings_automation"],
      activate: true,
    });
    expect(res.ok).toBe(true);
    expect(res.activatedTools).toContain("create_course");
    expect(res.activatedTools).toContain("list_scheduled_workflows");

    const step1 = await controller.prepareStep({ stepNumber: 1, messages: [] });
    expect(step1?.activeTools).toContain("create_course");
    expect(step1?.activeTools).toContain("list_scheduled_workflows");

    // Disabled domains strip their tools cleanly
    const filtered = filterToolsByDisabledDomains(allTools, ["courses", "settings_automation"]);
    expect(filtered.create_course).toBeUndefined();
    expect(filtered.list_scheduled_workflows).toBeUndefined();
    expect(filtered.get_mastery_overview).toBeDefined();

    // Explicitly requested extension-builder intent must survive tight openai-compatible tool caps
    const extDomains = inferIntentDomains({
      userRequest: "Tạo và thử công cụ tính lãi kép và lệnh /compound",
      surface: "standalone",
    });
    expect(extDomains).toContain("settings_automation");
    const cappedTools: ToolSet = {
      ...Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`read_doc_item_${i}`, {} as ToolSet[string]])),
      ...allTools,
      test_custom_tool_draft: {} as ToolSet[string],
      propose_upsert_custom_tool: {} as ToolSet[string],
      propose_upsert_command: {} as ToolSet[string],
      custom_compound: {} as ToolSet[string],
      discover_workspace_tools: {} as ToolSet[string],
    };
    const cappedActive = resolveInitialActiveToolNames({
      allTools: cappedTools,
      activatedDomains: extDomains,
      explicitDomains: ["settings_automation"],
      maxInitial: 28,
    });
    expect(cappedActive.length).toBeLessThanOrEqual(28);
    expect(cappedActive).toContain("test_custom_tool_draft");
    expect(cappedActive).toContain("propose_upsert_custom_tool");
    expect(cappedActive).toContain("propose_upsert_command");
    expect(cappedActive).toContain("custom_compound");
  });

  it("compacts bulky messages mid-run when context utilization crosses 72%", async () => {
    const controller = createHarnessLoopController({
      hasTools: true,
      maxSteps: 10,
      locale: "en",
      contextWindow: 4096,
    });
    const bulkyMessages: ModelMessage[] = Array.from({ length: 12 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `Turn ${idx}: ${"x".repeat(1600)}`,
    }));

    const stepRes = await controller.prepareStep({
      stepNumber: 3,
      messages: bulkyMessages,
    });
    expect(controller.state.compactedMidRun).toBe(true);
    expect(stepRes?.messages?.length).toBeLessThan(bulkyMessages.length);
  });

  it("repairs stringified tool arguments universally and exposes all safe read tools to sub-agents", async () => {
    const allTools = buildFullWorkspaceDomainTools({
      locale: "en",
      documentId: docId,
      allowWrites: true,
    });

    const repaired = await repairStudioCall({
      toolCall: {
        type: "tool-call",
        toolCallId: "tc_1",
        toolName: "bulk_organize_documents",
        input: JSON.stringify({
          ids: '["doc_1","doc_2"]',
          action: "add_tags",
          tags: '["math"]',
        }),
      },
      tools: allTools,
      error: new Error("Schema mismatch") as never,
      inputSchema: async () => ({}),
      messages: [],
      system: undefined,
      instructions: undefined,
    });
    expect(repaired).not.toBeNull();
    const parsed = JSON.parse(repaired!.input);
    expect(parsed.ids).toEqual(["doc_1", "doc_2"]);
    expect(parsed.tags).toEqual(["math"]);

    const subSafe = filterSafeSubAgentTools({
      ...allTools,
      sandbox_list_files: {} as ToolSet[string],
      sandbox_run_sql: {} as ToolSet[string],
      sandbox_run_local_command: {} as ToolSet[string],
    });
    expect(subSafe.get_mastery_overview).toBeDefined();
    expect(subSafe.get_dashboard_summary).toBeDefined();
    expect(subSafe.list_library_documents_overview).toBeDefined();
    expect(subSafe.sandbox_list_files).toBeDefined();
    expect(subSafe.sandbox_run_sql).toBeDefined();
    // Mutating and dangerous tools must NEVER leak into sub-agents
    expect(subSafe.create_course).toBeUndefined();
    expect(subSafe.delete_course).toBeUndefined();
    expect(subSafe.sandbox_run_local_command).toBeUndefined();
  });

  it("executes across Concepts, Dashboard/Study Sessions, Courses, Bookmarks, Settings, and Navigation", async () => {
    const tools = buildFullWorkspaceDomainTools({
      locale: "en",
      documentId: docId,
      allowWrites: true,
    });

    // 1. Concepts & Misconceptions
    const seeded = await (tools.seed_concepts_from_toc as unknown as ExecTool).execute({});
    expect(seeded.ok).toBe(true);
    const createdConcept = await (tools.create_concept as unknown as ExecTool).execute({
      title: "Orthogonality",
      shortDefinition: "Inner product equals zero",
      unitIndex: 1,
    });
    expect(createdConcept.ok).toBe(true);
    const conceptId = (createdConcept.concept as { id: string }).id;
    const misc = await (tools.record_misconception as unknown as ExecTool).execute({
      conceptId,
      description: "Confuses orthogonal with parallel",
    });
    expect(misc.ok).toBe(true);
    const resolvedMisc = await (tools.resolve_misconception as unknown as ExecTool).execute({
      misconceptionId: misc.misconceptionId,
      status: "resolved",
    });
    expect(resolvedMisc.ok).toBe(true);

    // 2. Courses lifecycle
    const courseRes = await (tools.create_course as unknown as ExecTool).execute({
      title: "MIT 18.06",
      description: "Linear Algebra",
      documentIds: [docId],
      learningMode: "deep_mastery",
    });
    expect(courseRes.ok).toBe(true);
    expect(courseRes.documentCount).toBe(1);

    // 3. Dashboard & Study Session
    const dash = await (tools.get_dashboard_summary as unknown as ExecTool).execute({});
    expect(dash.ok).toBe(true);
    const studySess = await (tools.create_study_session as unknown as ExecTool).execute({
      scopeType: "document",
      scopeId: docId,
      budgetMinutes: 15,
    });
    expect(studySess.ok).toBe(true);

    // 4. Bookmarks & Library overview
    const bm = await (tools.create_document_bookmark as unknown as ExecTool).execute({
      unitIndex: 2,
      title: "Key Eigenvalue Theorem",
    });
    expect(bm.ok).toBe(true);
    const lib = await (tools.list_library_documents_overview as unknown as ExecTool).execute({
      query: "Linear",
    });
    expect(lib.totalMatched).toBe(1);

    // 5. Settings & Scheduled Workflows
    const sched = await (tools.create_scheduled_workflow as unknown as ExecTool).execute({
      name: "Morning Study Brief",
      kind: "daily_briefing",
      scheduleExpr: "daily@08:00",
    });
    expect(sched.ok).toBe(true);
    const settingsRes = await (tools.inspect_workspace_settings as unknown as ExecTool).execute({});
    expect(settingsRes.ok).toBe(true);

    // 6. Cross-App Navigation guard
    const navOk = await (tools.navigate_workspace_route as unknown as ExecTool).execute({
      route: `/courses/${courseRes.courseId}`,
    });
    expect(navOk.ok).toBe(true);
    const navBlocked = await (tools.navigate_workspace_route as unknown as ExecTool).execute({
      route: "https://evil.example.com",
    });
    expect(navBlocked.ok).toBe(false);
  });

  it("supports Guided vs Autonomous permission policy and True Pause -> Execute -> Auto-Resume", async () => {
    expect(resolveToolRiskLevel("create_course")).toBe("review");
    expect(resolveToolRiskLevel("delete_course")).toBe("dangerous");
    expect(resolveToolRiskLevel("apply_settings_profile")).toBe("dangerous");

    expect(evaluateToolPermission("create_course", { autonomyMode: "guided" }).decision).toBe("ask");
    expect(evaluateToolPermission("create_course", { autonomyMode: "autonomous" }).decision).toBe("allow");
    expect(evaluateToolPermission("delete_course", { autonomyMode: "autonomous" }).decision).toBe("ask");

    // Simulate paused checkpoint for `create_course`, then approve & execute directly!
    const runId = "run_pause_exec_1";
    saveRunCheckpoint({
      id: runId,
      sessionId,
      surface: "standalone",
      assistantMessageId: "msg_ast_1",
      status: "paused_for_approval",
      stepIndex: 1,
      pendingApproval: {
        id: "apr_1",
        toolCallId: "tc_create_course",
        toolName: "create_course",
        label: "Create Course",
        riskLevel: "review",
        args: { title: "Auto-Resumed Course", documentIds: [docId] },
        stepIndex: 1,
      },
      checkpointPayload: {
        toolName: "create_course",
        toolInput: { title: "Auto-Resumed Course", documentIds: [docId] },
        locale: "en",
      },
    });

    const resolved = resolveRunApprovalDecision({
      runId,
      decision: "approve_always",
    });
    expect(resolved).not.toBeNull();
    expect(resolved!.policy?.alwaysAllowTools).toContain("create_course");

    const execRes = await executeApprovedCheckpointTool(resolved!.checkpoint);
    expect(execRes?.executed).toBe(true);
    expect(execRes?.ok).toBe(true);
    expect(execRes?.autoResumePrompt).toContain("create_course");
    expect((execRes?.output as { title?: string })?.title).toBe("Auto-Resumed Course");
  });
});
