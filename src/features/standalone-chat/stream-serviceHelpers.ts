import { resolveAiTaskRuntime, type ResolvedAiTaskRuntime } from "@/features/settings/server";
import { resolveChatAutoRouting } from "@/features/chat/server";
import { prepareTurn } from "@/features/chat-extensions/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import {
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { wrapModelForChat } from "@/lib/ai/native-tools";
import { combineAbortSignals } from "@/lib/ai/abort";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import { ApiError } from "@/shared/api/route-handler";
import type { StandaloneTurnLock } from "./run-manager";
import type { StandaloneStreamRequestInput } from "./schemas";
import type { StandaloneRuntimeOptions } from "./types";
import { resolveBuiltInAssistant } from "./presets";
import type { SyncedChatDefaults } from "./session-service";

export async function loadStandaloneTurnContext(args: {
  parsed: StandaloneStreamRequestInput;
  turnLock?: StandaloneTurnLock;
  db: ReturnType<typeof getDb>;
  defaults: SyncedChatDefaults;
}) {
  const { turnLock, db, defaults } = args;
  let parsed = args.parsed;

  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }
  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped before it started.");
  }

  const projectRow = sessionRow.projectId
    ? db
        .select()
        .from(schema.chatProjects)
        .where(eq(schema.chatProjects.id, sessionRow.projectId))
        .get()
    : null;

  const activeAssistantId =
    sessionRow.assistantId || defaults.chatDefaultAssistantId;
  const builtInAssistant = resolveBuiltInAssistant(
    activeAssistantId,
    parsed.locale
  );
  const customAssistant =
    !builtInAssistant && activeAssistantId
      ? db
          .select()
          .from(schema.chatAssistants)
          .where(eq(schema.chatAssistants.id, activeAssistantId))
          .get()
      : null;

  const turn = await prepareTurn(
    {
      surface: "standalone",
      projectId: sessionRow.projectId,
      assistantId: activeAssistantId,
    },
    parsed.message
  );
  parsed = {
    ...parsed,
    message: turn.message,
    providerId: turn.parsed?.providerId || parsed.providerId,
  };
  const requestedProviderId =
    parsed.providerId ||
    sessionRow.providerId ||
    projectRow?.defaultProviderId ||
    customAssistant?.defaultProviderId ||
    defaults.chatDefaultProviderId ||
    undefined;

  const autoRoute = resolveChatAutoRouting({
    requestedProviderId,
    locale: parsed.locale,
    signals: {
      message: parsed.message,
      hasImage: Boolean(parsed.imageDataUrl),
      attachmentCount: parsed.attachments?.length ?? 0,
      refCount: parsed.workspaceRefs?.length ?? 0,
      webSearch: Boolean(parsed.runtimeOptions?.webSearch),
      codeExecution: Boolean(parsed.runtimeOptions?.codeExecution),
    },
  });

  const aiTask = resolveAiTaskRuntime("standaloneChat", {
    locale: parsed.locale,
    explicitProviderId: autoRoute.explicitProviderId,
    explicitModel: turn.parsed?.model,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng thêm API Key trong Cài đặt AI."
        : "No AI Provider configured. Please add one in AI Settings."
    );
  }

  const parsedImage = parsed.imageDataUrl
    ? parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale)
    : null;

  if (
    parsedImage &&
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ nhận ảnh. Hãy chuyển sang model Vision.`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support image inputs.`
    );
  }

  return {
    parsed,
    sessionRow,
    projectRow,
    activeAssistantId,
    builtInAssistant,
    customAssistant,
    turn,
    aiTask,
    providerCfg,
    parsedImage,
    routedTier: autoRoute.routedTier,
    routedReason: autoRoute.routedReason,
  };
}

export function computeStandaloneCallConfig(args: {
  aiTask: ResolvedAiTaskRuntime;
  providerCfg: ResolvedProviderConfig;
  runtimeOpts: StandaloneRuntimeOptions;
  caps: ModelCapabilities;
  turnLock?: StandaloneTurnLock;
}) {
  const { aiTask, providerCfg, runtimeOpts, caps, turnLock } = args;
  const baseModel = createLanguageModelFromConfig(providerCfg);
  const model = wrapModelForChat(baseModel, caps);
  const timeoutMs =
    aiTask.timeoutMs === 0
      ? 0
      : aiTask.fieldSources.timeoutMs !== "global"
        ? aiTask.timeoutMs
        : getEffectiveTimeoutMs(providerCfg, Math.max(aiTask.timeoutMs, 300_000));
  // Detached AbortController: client disconnect / page reload will NOT abort the LLM stream.
  // Only explicit stopStandaloneSessionRuns() or timeout aborts it.
  const runAbortController =
    turnLock?.abortController ?? new AbortController();
  const combinedSignal = combineAbortSignals(
    runAbortController.signal,
    timeoutMs
  );

  const requestedMaxTokens =
    runtimeOpts.maxTokens && runtimeOpts.maxTokens > 0
      ? runtimeOpts.maxTokens
      : Math.max(providerCfg.maxTokens, 4096);
  const maxOutputTokens = getEffectiveMaxTokens(providerCfg, requestedMaxTokens);

  const callParams = buildGenerationCallParams(providerCfg, {
    temperature:
      runtimeOpts.temperature !== null && runtimeOpts.temperature !== undefined
        ? runtimeOpts.temperature
        : undefined,
    reasoningEffort: runtimeOpts.reasoningEffort,
    thinkingBudget: runtimeOpts.thinkingBudget,
    includeThoughts:
      aiTask.includeThoughts ??
      (caps.supportsReasoning && runtimeOpts.reasoningEffort !== "none"),
  });

  return {
    model,
    runAbortController,
    combinedSignal,
    maxOutputTokens,
    callParams,
  };
}

export function commitStandaloneTurnState(args: {
  sqlite: ReturnType<typeof getSqlite>;
  db: ReturnType<typeof getDb>;
  parsed: StandaloneStreamRequestInput;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  turn: Awaited<ReturnType<typeof prepareTurn>>;
  emptyAssistantIdsToDelete: string[];
  deactivateSiblingsParentId: string | null | undefined;
  pendingUserRow: typeof schema.chatMessages.$inferInsert | null;
  resolvedSessionTitle: string;
}): string {
  const {
    sqlite,
    db,
    parsed,
    sessionRow,
    turn,
    emptyAssistantIdsToDelete,
    deactivateSiblingsParentId,
    pendingUserRow,
    resolvedSessionTitle,
  } = args;

  const prepareTurnTx = sqlite.transaction(() => {
    for (const emptyId of emptyAssistantIdsToDelete) {
      db.delete(schema.chatMessages)
        .where(eq(schema.chatMessages.id, emptyId))
        .run();
    }
    if (deactivateSiblingsParentId !== undefined) {
      if (deactivateSiblingsParentId === null) {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, parsed.sessionId),
              isNull(schema.chatMessages.parentMessageId)
            )
          )
          .run();
      } else {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, parsed.sessionId),
              eq(schema.chatMessages.parentMessageId, deactivateSiblingsParentId)
            )
          )
          .run();
      }
    }
    if (pendingUserRow) {
      db.insert(schema.chatMessages).values(pendingUserRow).run();
    }
    const initialSessionPatch: Partial<typeof schema.chatSessions.$inferInsert> = {
      updatedAt: Date.now(),
    };
    if (resolvedSessionTitle && resolvedSessionTitle !== sessionRow.title) {
      const current = db
        .select({ title: schema.chatSessions.title })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .get();
      if (current?.title === sessionRow.title) {
        initialSessionPatch.title = resolvedSessionTitle;
      }
    }
    if (!parsed.compareGroupId && parsed.providerId && !turn.parsed?.providerId) {
      initialSessionPatch.providerId = parsed.providerId;
    }
    db.update(schema.chatSessions)
      .set(initialSessionPatch)
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();
  });
  prepareTurnTx();

  // Never send a stale title back to the client after a concurrent rename.
  const latestTitle = db
    .select({ title: schema.chatSessions.title })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get()?.title;
  return latestTitle || resolvedSessionTitle;
}
