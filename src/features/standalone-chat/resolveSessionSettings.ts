import { resolveAiTaskRuntime } from "@/features/settings/server";
import { prepareTurn } from "@/features/chat-extensions/server";
import { generateText } from "ai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import { buildWebSearchGuidanceBlock } from "@/lib/ai/web-search";
import { combineAbortSignals } from "@/lib/ai/abort";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import {
  buildAgentResearchTools, buildExternalMcpTools, registeredArtifactTools,
  buildChatPluginRuntime, buildSlashCommandDirectivesBlock, buildWorkspaceFileTools,
  buildWorkspaceManifestPrompt, buildWorkspaceSandboxTool, listWorkspaceFilesForContext,
  buildExecutionModePromptHint, buildFullWorkspaceDomainTools, buildPromptCacheEnvelope,
  buildWorkspaceHarnessPromptHint, filterToolsByDisabledDomains, formatHierarchicalRulesBlock,
  inferIntentDomains, resolveActiveMemories, resolveHierarchicalRules,
} from "@/features/chat/server";
import { resolveExecutionMode } from "@/core";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
import { type StandaloneTurnLock } from "./run-manager";
import type { StandaloneStreamRequestInput } from "./schemas";
import type { StandaloneRuntimeOptions, WorkspaceRefItem } from "./types";
import { buildStandaloneSystemPrompt } from "./prompts";
import { buildWorkspaceContextBlock } from "./workspace-context";
import { buildWorkspaceAgentTools } from "./workspace-tools";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";
import type { SyncedChatDefaults } from "./session-service";
import type { ChatAssistantItem } from "./types";
import { prepareSessionHistory } from "./prepareSessionHistory";

interface ResolveSessionSettingsArgs {
  existingRows: ReturnType<typeof prepareSessionHistory>["existingRows"];
  parsed: StandaloneStreamRequestInput;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  providerCfg: ResolvedProviderConfig;
  turnLock: StandaloneTurnLock | undefined;
  db: ReturnType<typeof getDb>;
  projectRow: typeof schema.chatProjects.$inferSelect | null | undefined;
  turn: Awaited<ReturnType<typeof prepareTurn>>;
  parsedImage: ParsedImageDataUrl | null;
  activeAssistantId: string;
  defaults: SyncedChatDefaults;
  builtInAssistant: ChatAssistantItem | null;
  customAssistant: typeof schema.chatAssistants.$inferSelect | null | undefined;
}

async function resolveRollingSummary(params: {
  existingRows: ResolveSessionSettingsArgs["existingRows"];
  parsed: StandaloneStreamRequestInput;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  turnLock: StandaloneTurnLock | undefined;
  db: ReturnType<typeof getDb>;
}): Promise<string> {
  const { existingRows, parsed, sessionRow, turnLock, db } = params;
  // Discard stale summary if the active branch diverged from summaryThroughMessageId.
  let rollingSummary =
    sessionRow.summaryThroughMessageId &&
    !existingRows.some((m) => m.id === sessionRow.summaryThroughMessageId)
      ? ""
      : sessionRow.rollingSummary || "";

  if (existingRows.length <= 12 || parsed.compareGroupId) {
    return rollingSummary;
  }

  const agedRows = existingRows.slice(0, -10);
  const lastAged = agedRows[agedRows.length - 1];
  const alreadyThroughIdx = sessionRow.summaryThroughMessageId
    ? agedRows.findIndex((m) => m.id === sessionRow.summaryThroughMessageId)
    : -1;
  const unsummarized = agedRows.slice(alreadyThroughIdx + 1);

  const aiTask = resolveAiTaskRuntime("chatCompaction", { locale: parsed.locale });
  const fastCfg = aiTask.config;
  const threshold = Number(aiTask.override.taskParams?.compactionThreshold ?? 4);
  if (!lastAged || unsummarized.length < threshold || !fastCfg) {
    return rollingSummary;
  }

  try {
    const fastModel = createLanguageModelFromConfig(fastCfg);
    const transcript = unsummarized
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 320)}`)
      .join("\n")
      .slice(0, 4500);
    const sumRes = await generateText({
      maxRetries: 0,
      model: fastModel,
      temperature: 0.2,
      maxOutputTokens: 320,
      abortSignal: combineAbortSignals(turnLock?.abortController.signal, 12_000),
      prompt: `Update the concise conversation memory (<= 180 words, same language) capturing key decisions, preferences, facts, and open tasks.\n\nPREVIOUS MEMORY:\n${rollingSummary || "(none)"}\n\nNEW TURNS:\n${transcript}`,
    });
    const nextSummary = sumRes.text.trim().slice(0, 1400);
    if (nextSummary) {
      rollingSummary = nextSummary;
      db.update(schema.chatSessions)
        .set({
          rollingSummary: nextSummary,
          summaryThroughMessageId: lastAged.id,
        })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    }
  } catch {
    // Non-fatal
  }
  return rollingSummary;
}

async function resolveWorkspaceContext(params: {
  sessionRow: typeof schema.chatSessions.$inferSelect;
  projectRow: typeof schema.chatProjects.$inferSelect | null | undefined;
  parsed: StandaloneStreamRequestInput;
  providerCfg: ResolvedProviderConfig;
  userRequest: string;
}) {
  const { sessionRow, projectRow, parsed, providerCfg, userRequest } = params;
  const projectRefs = projectRow
    ? safeJsonParse<WorkspaceRefItem[]>(projectRow.pinnedRefsJson, [])
    : [];
  const sessionDocumentRefs: WorkspaceRefItem[] =
    sessionRow.kind === "document" && sessionRow.documentId
      ? [{ kind: "document", id: sessionRow.documentId, title: "Document" }]
      : [];
  const allRefs = [
    ...sessionDocumentRefs,
    ...projectRefs,
    ...(parsed.workspaceRefs ?? []),
  ];
  const workspaceContextBudget = providerCfg.options?.contextWindow
    ? Math.max(8_000, Math.min(96_000, Math.round(providerCfg.options.contextWindow * 4 * 0.3)))
    : 24_000;
  const workspaceContextBlock =
    allRefs.length > 0
      ? await buildWorkspaceContextBlock({
          refs: allRefs,
          query: userRequest,
          locale: parsed.locale,
          providerId: providerCfg.id,
          charBudget: workspaceContextBudget,
        })
      : "";
  return { allRefs, workspaceContextBlock };
}

async function resolveToolsForSession(params: {
  providerCfg: ResolvedProviderConfig;
  runtimeOpts: StandaloneRuntimeOptions;
  parsed: StandaloneStreamRequestInput;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  turn: Awaited<ReturnType<typeof prepareTurn>>;
  parsedImage: ParsedImageDataUrl | null;
  workspaceFiles: ReturnType<typeof listWorkspaceFilesForContext>;
  activeAssistantId: string;
  userRequest: string;
  caps: ReturnType<typeof resolveModelCapabilities>;
  allRefs: WorkspaceRefItem[];
  existingRows: ResolveSessionSettingsArgs["existingRows"];
  defaults: SyncedChatDefaults;
}) {
  const {
    providerCfg, runtimeOpts, parsed, sessionRow, turn, parsedImage, workspaceFiles,
    activeAssistantId, userRequest, caps, allRefs, existingRows, defaults,
  } = params;

  const buildNative = (allowProviderDefined = true) =>
    buildNativeProviderTools(
      providerCfg,
      {
        webSearch: Boolean(runtimeOpts.webSearch),
        urlContext: Boolean(runtimeOpts.urlContext),
        codeExecution: Boolean(runtimeOpts.codeExecution),
        allowProviderDefined,
      },
      parsed.locale
    );

  let nativeToolsResult = buildNative(true);
  const workspaceRequested = Boolean(runtimeOpts.workspaceTools);
  const needsCustomTools = workspaceRequested || workspaceFiles.length > 0;
  let nativeToolsDropped = false;
  if (
    needsCustomTools &&
    nativeToolsResult.hasProviderDefinedTools &&
    !caps.supportsMixedProviderAndCustomTools
  ) {
    // Drop only provider-defined tools; keep PageWise safe fallbacks.
    nativeToolsResult = buildNative(false);
    nativeToolsDropped = true;
  }

  const noteDocumentId =
    sessionRow.kind === "document" ? sessionRow.documentId ?? undefined : undefined;
  const preferredFlashcardDocumentId =
    sessionRow.documentId ?? allRefs.find((ref) => ref.kind === "document")?.id;

  const { tools: extensionTools, activeSkillSlugs, skillsSummaryBlock, priorityTools, extensions } =
    await buildChatPluginRuntime({
      turn,
      fileKinds: [
        ...(parsedImage ? ["image"] : []),
        ...(parsed.attachments ?? []).flatMap((f) => [f.kind, f.name.split(".").pop()?.toLowerCase() ?? ""]),
        ...workspaceFiles.flatMap((f) => [f.kind, f.relativePath.split(".").pop()?.toLowerCase() ?? ""]),
      ],
      surface: "standalone",
      sessionId: parsed.sessionId,
      assistantId: activeAssistantId,
      projectId: sessionRow.projectId,
      userRequest,
      locale: parsed.locale,
      allowTools: workspaceRequested && caps.supportsFunctionCalling,
      mcp: workspaceRequested && caps.supportsFunctionCalling ? await buildExternalMcpTools() : {},
    });

  const canAttachFileGenTools =
    workspaceRequested ||
    !nativeToolsResult.hasProviderDefinedTools ||
    caps.supportsMixedProviderAndCustomTools;

  const combinedTools = {
    ...nativeToolsResult.tools,
    ...(canAttachFileGenTools
      ? await registeredArtifactTools({ locale: parsed.locale, sessionId: parsed.sessionId, existingRows })
      : {}),
    ...(workspaceRequested
      ? {
          ...buildWorkspaceAgentTools({
            locale: parsed.locale,
            providerId: providerCfg.id,
            permissions: defaults.chatWorkspaceToolPermissions,
            documentId: noteDocumentId,
            preferredFlashcardDocumentId,
          }),
          ...buildAgentResearchTools({
            locale: parsed.locale,
            allowUrlFetch: Boolean(runtimeOpts.urlContext || runtimeOpts.webSearch),
          }),
          ...buildFullWorkspaceDomainTools({
            locale: parsed.locale,
            documentId: preferredFlashcardDocumentId,
            providerId: providerCfg.id,
            allowWrites: defaults.chatWorkspaceToolPermissions.proposeWrites !== false,
            disabledDomains: runtimeOpts.disabledDomains,
          }),
          ...extensionTools,
        }
      : {}),
    ...(workspaceFiles.length > 0
      ? buildWorkspaceFileTools({
          sessionId: parsed.sessionId,
          projectId: sessionRow.projectId,
          locale: parsed.locale,
        })
      : {}),
    ...(workspaceRequested || workspaceFiles.length > 0 || runtimeOpts.codeExecution
      ? buildWorkspaceSandboxTool({
          sessionId: parsed.sessionId,
          projectId: sessionRow.projectId,
          locale: parsed.locale,
        })
      : {}),
  };

  const filteredCombinedTools = filterToolsByDisabledDomains(
    combinedTools,
    runtimeOpts.disabledDomains
  );

  return {
    nativeToolsResult,
    nativeToolsDropped,
    allowWorkspaceTools: workspaceRequested,
    noteDocumentId,
    activeSkillSlugs,
    skillsSummaryBlock,
    priorityTools,
    extensions,
    combinedTools: filteredCombinedTools,
  };
}

function assembleStandalonePrompt(params: {
  parsed: StandaloneStreamRequestInput;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  projectRow: typeof schema.chatProjects.$inferSelect | null | undefined;
  providerCfg: ResolvedProviderConfig;
  defaults: SyncedChatDefaults;
  builtInAssistant: ChatAssistantItem | null;
  customAssistant: typeof schema.chatAssistants.$inferSelect | null | undefined;
  runtimeOpts: StandaloneRuntimeOptions;
  effectiveCustomPrompt: string;
  userRequest: string;
  rollingSummary: string;
  workspaceContextBlock: string;
  workspaceFilesManifest: string;
  toolsBundle: Awaited<ReturnType<typeof resolveToolsForSession>>;
}): string {
  const {
    parsed, sessionRow, projectRow, providerCfg, defaults, builtInAssistant, customAssistant,
    runtimeOpts, effectiveCustomPrompt, userRequest, rollingSummary, workspaceContextBlock,
    workspaceFilesManifest, toolsBundle,
  } = params;

  const learnerProfileBlock = defaults.chatUseLearnerProfile
    ? buildLearnerProfilePrompt(getLearnerProfile(), parsed.locale)
    : "";
  const rollingSummaryBlock = rollingSummary
    ? parsed.locale === "vi"
      ? `TÓM TẮT MẠCH HỘI THOẠI TRƯỚC ĐÓ:\n${rollingSummary}`
      : `EARLIER CONVERSATION MEMORY:\n${rollingSummary}`
    : "";
  const activeRules = defaults.chatCustomRules
    .filter((r) => r.enabled && r.content.trim())
    .map((r) => ({ title: r.title, content: r.content }));
  const webSearchGuidance =
    runtimeOpts.webSearch || runtimeOpts.urlContext ? buildWebSearchGuidanceBlock(parsed.locale) : "";
  const activatedDomains = inferIntentDomains({
    userRequest,
    surface: "standalone",
    disabledDomains: runtimeOpts.disabledDomains,
  });
  const executionMode = resolveExecutionMode(runtimeOpts);
  const autonomyMode = executionMode === "autonomous" ? "autonomous" : "guided";
  const executionModeHint = buildExecutionModePromptHint(executionMode, parsed.locale);
  const harnessHint = toolsBundle.allowWorkspaceTools
    ? buildWorkspaceHarnessPromptHint({
        locale: parsed.locale,
        autonomyMode,
        activatedDomains,
        totalToolCount: Object.keys(toolsBundle.combinedTools).length,
      })
    : "";

  const hierarchicalRules = resolveHierarchicalRules({
    projectId: sessionRow.projectId,
    sessionId: parsed.sessionId,
  });
  const staticHierarchicalRules = formatHierarchicalRulesBlock(hierarchicalRules, parsed.locale, "static");
  const sessionHierarchicalRules = formatHierarchicalRulesBlock(hierarchicalRules, parsed.locale, "session");
  const structuredMemories = resolveActiveMemories({ projectId: sessionRow.projectId });
  const mergedMemoryItems = [
    ...defaults.chatMemoryItems.filter((item) => item.enabled).map((item) => item.content),
    ...structuredMemories.map((m) => m.content),
  ];

  const baseSystemPrompt = buildStandaloneSystemPrompt({
    locale: parsed.locale,
    globalSystemPrompt: defaults.chatGlobalSystemPrompt,
    activeRules,
    assistantName: builtInAssistant?.name || customAssistant?.name,
    assistantSystemPrompt: builtInAssistant?.systemPrompt || customAssistant?.systemPrompt,
    projectName: projectRow?.name,
    projectSystemPrompt: projectRow?.systemPrompt,
    sessionCustomSystemPrompt: effectiveCustomPrompt,
    memoryItems: mergedMemoryItems,
    learnerProfileBlock,
    rollingSummaryBlock,
    workspaceContextBlock: [workspaceContextBlock, workspaceFilesManifest, toolsBundle.skillsSummaryBlock]
      .filter(Boolean)
      .join("\n\n"),
    workspaceToolsEnabled: toolsBundle.allowWorkspaceTools,
    documentScopedNotes: Boolean(toolsBundle.noteDocumentId),
    nativeToolsDropped: toolsBundle.nativeToolsDropped,
    workspaceToolPermissions: defaults.chatWorkspaceToolPermissions,
  });

  const slashDirectives = buildSlashCommandDirectivesBlock({
    userRequest,
    locale: parsed.locale,
    surface: "standalone",
    activeSkillSlugs: toolsBundle.activeSkillSlugs,
  });

  return buildPromptCacheEnvelope({
    staticBlocks: [baseSystemPrompt, staticHierarchicalRules],
    dynamicBlocks: [
      sessionHierarchicalRules, executionModeHint, harnessHint, slashDirectives.block, webSearchGuidance,
    ],
    providerType: providerCfg.providerType,
  }).combinedSystem;
}

export async function resolveSessionSettings({
  existingRows, parsed, sessionRow, providerCfg, turnLock, db, projectRow, turn, parsedImage,
  activeAssistantId, defaults, builtInAssistant, customAssistant,
}: ResolveSessionSettingsArgs) {
  const userRequest = existingRows[existingRows.length - 1]?.content ?? parsed.message;
  const rollingSummary = await resolveRollingSummary({
    existingRows, parsed, sessionRow, turnLock, db,
  });

  const sessionSettings = safeJsonParse<StandaloneRuntimeOptions>(sessionRow.settingsJson, {});
  const preSlashCheck = buildSlashCommandDirectivesBlock({
    userRequest, locale: parsed.locale, surface: "standalone",
  });
  const runtimeOpts: StandaloneRuntimeOptions = sanitizeChatRuntimeOptions({
    ...sessionSettings,
    ...(parsed.runtimeOptions || {}),
    ...(preSlashCheck.runtimePatch.workspaceTools ? { workspaceTools: true } : {}),
    ...(preSlashCheck.runtimePatch.webSearch ? { webSearch: true } : {}),
    ...(preSlashCheck.runtimePatch.codeExecution ? { codeExecution: true } : {}),
  });

  const effectiveCustomPrompt =
    parsed.customSystemPrompt !== undefined
      ? parsed.customSystemPrompt
      : sessionRow.customSystemPrompt || "";

  const { allRefs, workspaceContextBlock } = await resolveWorkspaceContext({
    sessionRow, projectRow, parsed, providerCfg, userRequest,
  });

  const caps = resolveModelCapabilities({
    providerType: providerCfg.providerType,
    model: providerCfg.model,
    baseUrl: providerCfg.baseUrl,
    options: providerCfg.options,
  });

  const workspaceFiles = listWorkspaceFilesForContext({
    sessionId: parsed.sessionId,
    projectId: sessionRow.projectId,
  });
  const workspaceFilesManifest = buildWorkspaceManifestPrompt(workspaceFiles, parsed.locale);

  const toolsBundle = await resolveToolsForSession({
    providerCfg, runtimeOpts, parsed, sessionRow, turn, parsedImage, workspaceFiles,
    activeAssistantId, userRequest, caps, allRefs, existingRows, defaults,
  });

  const systemPrompt = assembleStandalonePrompt({
    parsed, sessionRow, projectRow, providerCfg, defaults, builtInAssistant, customAssistant,
    runtimeOpts, effectiveCustomPrompt, userRequest, rollingSummary, workspaceContextBlock,
    workspaceFilesManifest, toolsBundle,
  });

  return {
    combinedTools: toolsBundle.combinedTools,
    caps,
    workspaceFiles,
    runtimeOpts,
    priorityTools: toolsBundle.priorityTools,
    extensions: toolsBundle.extensions,
    systemPrompt,
    userRequest,
    nativeToolsResult: toolsBundle.nativeToolsResult,
  };
}
