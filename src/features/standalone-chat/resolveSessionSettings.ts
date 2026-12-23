import { resolveAiTaskRuntime } from "@/features/settings/server";
import { prepareTurn } from "@/features/chat-extensions/server";
import { generateText } from "ai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { buildNativeProviderTools } from "@/lib/ai/native-tools";
import { combineAbortSignals } from "@/lib/ai/abort";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import {
  buildAgentResearchTools, buildExternalMcpTools, registeredArtifactTools,
  buildChatPluginRuntime, buildWorkspaceFileTools, buildWorkspaceManifestPrompt,
  buildWorkspaceSandboxTool, listWorkspaceFilesForContext,
} from "@/features/chat/server";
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

export async function resolveSessionSettings({
  existingRows, parsed, sessionRow, providerCfg, turnLock, db, projectRow, turn, parsedImage,
  activeAssistantId, defaults, builtInAssistant, customAssistant,
}: ResolveSessionSettingsArgs) {
  // Regeneration and comparison must use the persisted question for retrieval and tools.
  const userRequest = existingRows[existingRows.length - 1]?.content ?? parsed.message;
  // Rolling summary for long standalone conversations (>12 turns).
  // Discard stale summary if the active branch diverged from summaryThroughMessageId.
  let rollingSummary = sessionRow.rollingSummary || "";
  if (
    sessionRow.summaryThroughMessageId &&
    !existingRows.some((m) => m.id === sessionRow.summaryThroughMessageId)
  ) {
    rollingSummary = "";
  }
  if (existingRows.length > 12 && !parsed.compareGroupId) {
    const agedRows = existingRows.slice(0, -10);
    const lastAged = agedRows[agedRows.length - 1];
    const alreadyThroughIdx = sessionRow.summaryThroughMessageId
      ? agedRows.findIndex((m) => m.id === sessionRow.summaryThroughMessageId)
      : -1;
    const unsummarized = agedRows.slice(alreadyThroughIdx + 1);

    const aiTask = resolveAiTaskRuntime("chatCompaction", { locale: parsed.locale });
    const fastCfg = aiTask.config;
    if (lastAged && unsummarized.length >= Number(aiTask.override.taskParams?.compactionThreshold??4)) {
      if (fastCfg) {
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
      }
    }
  }

  const sessionSettings = safeJsonParse<StandaloneRuntimeOptions>(
    sessionRow.settingsJson,
    {}
  );
  const runtimeOpts: StandaloneRuntimeOptions = sanitizeChatRuntimeOptions({
    ...sessionSettings,
    ...(parsed.runtimeOptions || {}),
  });

  const effectiveCustomPrompt =
    parsed.customSystemPrompt !== undefined
      ? parsed.customSystemPrompt
      : sessionRow.customSystemPrompt || "";

  // Merge @mentions + Project pinned refs
  const projectRefs = projectRow
    ? safeJsonParse<WorkspaceRefItem[]>(projectRow.pinnedRefsJson, [])
    : [];
  const sessionDocumentRefs: WorkspaceRefItem[] =
    sessionRow.kind === "document" && sessionRow.documentId
      ? [
          {
            kind: "document",
            id: sessionRow.documentId,
            title: "Document",
          },
        ]
      : [];
  const allRefs = [
    ...sessionDocumentRefs,
    ...projectRefs,
    ...(parsed.workspaceRefs ?? []),
  ];
  const workspaceContextBudget = providerCfg.options?.contextWindow
    ? Math.max(
        8_000,
        Math.min(
          96_000,
          Math.round(providerCfg.options.contextWindow * 4 * 0.3)
        )
      )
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

  const caps = resolveModelCapabilities({
    providerType: providerCfg.providerType,
    model: providerCfg.model,
    baseUrl: providerCfg.baseUrl,
    options: providerCfg.options,
  });

  const buildNative = (enabled: boolean, allowProviderDefined = true) =>
    buildNativeProviderTools(
      providerCfg,
      {
        webSearch: enabled && Boolean(runtimeOpts.webSearch),
        urlContext: enabled && Boolean(runtimeOpts.urlContext),
        codeExecution: enabled && Boolean(runtimeOpts.codeExecution),
        allowProviderDefined,
      },
      parsed.locale
    );
  let nativeToolsResult = buildNative(true);

  const workspaceFiles = listWorkspaceFilesForContext({
    sessionId: parsed.sessionId,
    projectId: sessionRow.projectId,
  });
  const workspaceFilesManifest = buildWorkspaceManifestPrompt(
    workspaceFiles,
    parsed.locale
  );

  // Workspace tools take priority: if the provider cannot mix provider-defined
  // (native) tools with custom tools, drop the native ones instead of silently
  // dropping workspace access.
  const workspaceRequested = Boolean(runtimeOpts.workspaceTools);
  const needsCustomTools = workspaceRequested || workspaceFiles.length > 0;
  let nativeToolsDropped = false;
  if (
    needsCustomTools &&
    nativeToolsResult.hasProviderDefinedTools &&
    !caps.supportsMixedProviderAndCustomTools
  ) {
    // Drop only provider-defined tools; keep PageWise safe fallbacks so web
    // search/code execution still work alongside workspace tools.
    nativeToolsResult = buildNative(true, false);
    nativeToolsDropped = true;
  }

  const allowWorkspaceTools = workspaceRequested;
  // Only document-kind sessions scope note tools to a document. An @mentioned
  // or project-pinned document is context, not a restriction on the Notes
  // vault (folders, canvases, daily notes must stay available).
  const noteDocumentId =
    sessionRow.kind === "document"
      ? sessionRow.documentId ?? undefined
      : undefined;
  const preferredFlashcardDocumentId =
    sessionRow.documentId ??
    allRefs.find((ref) => ref.kind === "document")?.id;

  const { tools: extensionTools, skillsSummaryBlock, priorityTools, extensions } = await buildChatPluginRuntime({
    turn,
    fileKinds: [...(parsedImage ? ["image"] : []),
      ...(parsed.attachments ?? []).flatMap(f => [f.kind, f.name.split(".").pop()?.toLowerCase() ?? ""]),
      ...workspaceFiles.flatMap(f => [f.kind, f.relativePath.split(".").pop()?.toLowerCase() ?? ""])],
    surface: "standalone",
    sessionId: parsed.sessionId, assistantId: activeAssistantId,
    projectId: sessionRow.projectId,
    userRequest,
    locale: parsed.locale,
    allowTools: allowWorkspaceTools && caps.supportsFunctionCalling,
    mcp: allowWorkspaceTools && caps.supportsFunctionCalling ? await buildExternalMcpTools() : {},
  });

  const canAttachFileGenTools =
    allowWorkspaceTools ||
    !nativeToolsResult.hasProviderDefinedTools ||
    caps.supportsMixedProviderAndCustomTools;

  const combinedTools = {
    ...nativeToolsResult.tools,
    ...(canAttachFileGenTools
      ? await registeredArtifactTools({ locale: parsed.locale, sessionId: parsed.sessionId, existingRows })
      : {}),
    ...(allowWorkspaceTools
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
    ...(workspaceFiles.length > 0 || runtimeOpts.codeExecution
      ? buildWorkspaceSandboxTool({
          sessionId: parsed.sessionId,
          projectId: sessionRow.projectId,
          locale: parsed.locale,
        })
      : {}),
  };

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

  const systemPrompt = buildStandaloneSystemPrompt({
    locale: parsed.locale,
    globalSystemPrompt: defaults.chatGlobalSystemPrompt,
    activeRules,
    assistantName: builtInAssistant?.name || customAssistant?.name,
    assistantSystemPrompt:
      builtInAssistant?.systemPrompt || customAssistant?.systemPrompt,
    projectName: projectRow?.name,
    projectSystemPrompt: projectRow?.systemPrompt,
    sessionCustomSystemPrompt: effectiveCustomPrompt,
    memoryItems: defaults.chatMemoryItems
      .filter((item) => item.enabled)
      .map((item) => item.content),
    learnerProfileBlock,
    rollingSummaryBlock,
    workspaceContextBlock: [
      workspaceContextBlock,
      workspaceFilesManifest,
      skillsSummaryBlock,
    ]
      .filter(Boolean)
      .join("\n\n"),
    workspaceToolsEnabled: allowWorkspaceTools,
    documentScopedNotes: Boolean(noteDocumentId),
    nativeToolsDropped,
    workspaceToolPermissions: defaults.chatWorkspaceToolPermissions,
  });

  return {
    combinedTools, caps, workspaceFiles, runtimeOpts, priorityTools, extensions, systemPrompt,
    userRequest, nativeToolsResult,
  };
}
