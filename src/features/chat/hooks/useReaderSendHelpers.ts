import type { TutorMode } from "@/contracts";
import type { ChatCitation, ChatMessageItem, ChatRuntimeOptions } from "../schemas";
import { translations } from "@/lib/i18n/translations";
import { sessionDraftKey } from "../draft-store";
import { consumeChatReply } from "../stream-reply";
import { SLASH_COMMANDS, matchSlashCommand } from "../slash-commands";
import { extractLeadingSkillTokens } from "../skill-tokens";
import type { ReaderChatState, ReaderSendOptions } from "./useReaderChatState";

type ReaderSendDeps = Pick<
  ReaderChatState,
  | "attachedImage" | "attachments" | "pinnedContexts" | "pluginCommands" | "locale"
  | "currentUnit" | "pageSnapshot" | "pageSnapshotUnit" | "activeSessionIdRef"
  | "isStreamingRef" | "creatingSession" | "deletingSession" | "uploadEpochRef"
  | "runtimeOptions" | "lastUserSelectionRef" | "attachedSelection" | "scope"
  | "lastNonSelectionScopeRef" | "selectedProviderId" | "providers"
  | "onCaptureCurrentPage" | "branchSwitchRef" | "setErrorMsg" | "setFollowups"
  | "followupAbortRef" | "setStreaming" | "setRunningSessionIds" | "setFailedTurn"
  | "input" | "setInput" | "messagesRef" | "beforeSendRef" | "abortControllerRef"
  | "setMessages" | "documentId" | "tutorMode" | "includeNotes" | "customSystemPrompt"
  | "studioContextRef" | "setSessions" | "onNavigate" | "onUiActionRef"
  | "setAttachedSelection" | "setAttachedImage" | "setAttachments" | "setPageSnapshot"
  | "setMessageRetry" | "setPageSnapshotUnit" | "setScope" | "studyMode" | "drafts"
>;

type FetchFollowupsFn = (
  sessionId: string,
  userText: string,
  assistantText: string,
  mode: TutorMode
) => Promise<void>;

function resolveSendContext(
  deps: ReaderSendDeps,
  textToSend: string,
  opts?: ReaderSendOptions
) {
  const isEditTurn = Boolean(opts?.editMessageId);
  const isRegenerateTurn = Boolean(opts?.regenerate || opts?.regenerateMessageId);
  // Study material shortcuts should neither send nor discard the unfinished composer draft.
  const isNormalTurn = !isEditTurn && !isRegenerateTurn && !opts?.preserveDraft;

  const useImage =
    opts?.overrideImage !== undefined
      ? opts.overrideImage
      : isNormalTurn
        ? deps.attachedImage
        : null;
  const useAttachments = isNormalTurn ? deps.attachments : [];
  const usePinnedContexts = isNormalTurn ? deps.pinnedContexts : [];
  const parseCommands = isNormalTurn || Boolean(opts?.queued);
  const parsedLeading = parseCommands ? extractLeadingSkillTokens(textToSend) : null;
  const slashParsed = parseCommands
    ? matchSlashCommand(textToSend, deps.pluginCommands)
    : null;
  const isBuiltInOrSkill = Boolean(
    parsedLeading &&
      parsedLeading.commands.length > 0 &&
      parsedLeading.commands.every(
        (cmd) =>
          SLASH_COMMANDS.some((s) => s.command === cmd) ||
          !deps.pluginCommands.some((p) => p.command === cmd)
      )
  );
  // Keep built-in commands & skills clean (`"/grill-me ..."`) so user bubbles show pills
  // and backend injects the full directives invisibly; keep buildPrompt for plugin templates.
  const expandedText =
    slashParsed && !isBuiltInOrSkill
      ? slashParsed.cmd.buildPrompt(slashParsed.arg, deps.locale, deps.currentUnit)
      : textToSend;

  const initialPageSnapshot = isNormalTurn ? deps.pageSnapshot : null;
  const effectiveSnapshotUnit = isNormalTurn ? deps.pageSnapshotUnit : null;
  const hasVisualOrFile = Boolean(
    useImage || useAttachments.length > 0 || initialPageSnapshot
  );
  const defaultAttachmentPrompt =
    deps.locale === "vi"
      ? "Hãy phân tích và giải thích tệp/hình ảnh đính kèm này theo ngữ cảnh tài liệu."
      : "Analyze and explain the attached file(s)/image in context of the document.";
  const trimmed = expandedText.trim() || (hasVisualOrFile ? defaultAttachmentPrompt : "");

  const effectiveRuntimeOpts = resolveCommandRuntime(deps, parsedLeading, slashParsed);

  const useSelection =
    opts?.overrideSelection !== undefined
      ? opts.overrideSelection
      : isRegenerateTurn && !opts?.regenerateMessageId
        ? deps.lastUserSelectionRef.current
        : isNormalTurn ? deps.attachedSelection : null;

  const rawScope = opts?.overrideScope ?? slashParsed?.cmd.overrideScope ?? deps.scope;
  const effectiveScope: "selection" | "unit" | "book" = useSelection
    ? "selection"
    : rawScope === "selection"
      ? deps.lastNonSelectionScopeRef.current
      : rawScope;

  const useUnit =
    opts?.overrideUnit ??
    useSelection?.unitIndex ??
    (initialPageSnapshot ? effectiveSnapshotUnit ?? deps.currentUnit : deps.currentUnit);

  const effectiveProviderId = opts?.overrideProviderId || deps.selectedProviderId;
  const currentProv =
    deps.providers.find((p) => p.id === effectiveProviderId) || deps.providers[0];

  return {
    isNormalTurn, useImage, useAttachments, usePinnedContexts, slashParsed,
    initialPageSnapshot, trimmed, effectiveRuntimeOpts, useSelection,
    effectiveScope, useUnit, effectiveProviderId, currentProv,
  };
}

type ResolvedSendContext = ReturnType<typeof resolveSendContext>;

async function resolveVisionSnapshot(
  ctx: ResolvedSendContext,
  onCaptureCurrentPage?: () => Promise<string | null>
): Promise<string | null> {
  const shouldAutoCapture =
    !ctx.initialPageSnapshot &&
    ctx.isNormalTurn &&
    (ctx.effectiveRuntimeOpts.autoPageVision || ctx.slashParsed?.cmd.capturePageIfPossible) &&
    ctx.currentProv?.capabilities?.supportsVision &&
    onCaptureCurrentPage;
  if (!shouldAutoCapture) return ctx.initialPageSnapshot;
  try {
    return await onCaptureCurrentPage();
  } catch {
    return null;
  }
}

function applyOptimisticMessages(
  setMessages: ReaderSendDeps["setMessages"],
  tempUserId: string,
  tempAssistantMsg: ChatMessageItem,
  ctx: ResolvedSendContext,
  opts?: ReaderSendOptions
): void {
  if (opts?.editMessageId) {
    const tempUserMsg: ChatMessageItem = {
      id: tempUserId,
      role: "user",
      content: ctx.trimmed,
      citations: [],
    };
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === opts.editMessageId);
      const prefix = idx >= 0 ? prev.slice(0, idx) : prev;
      return [...prefix, tempUserMsg, tempAssistantMsg];
    });
    return;
  }
  if (opts?.regenerateMessageId) {
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === opts.regenerateMessageId);
      const prefix = idx >= 0 ? prev.slice(0, idx) : prev;
      return [...prefix, tempAssistantMsg];
    });
    return;
  }
  if (opts?.regenerate) {
    setMessages((prev) => {
      const copy = [...prev];
      if (copy.length > 0 && copy[copy.length - 1].role === "assistant") {
        copy.pop();
      }
      return [...copy, tempAssistantMsg];
    });
    return;
  }
  const tempUserMsg: ChatMessageItem = {
    id: tempUserId,
    role: "user",
    content: ctx.trimmed,
    contextSnippet: ctx.useSelection?.text?.slice(0, 280) || null,
    imageDataUrl: ctx.useImage || null,
    attachments: ctx.useAttachments.length > 0 ? ctx.useAttachments : undefined,
    citations: [],
  };
  setMessages((prev) => [...prev, tempUserMsg, tempAssistantMsg]);
}

function buildChatRequestBody(
  deps: ReaderSendDeps,
  sessionId: string,
  ctx: ResolvedSendContext,
  effectivePageSnapshot: string | null,
  opts?: ReaderSendOptions
) {
  return {
    documentId: deps.documentId,
    sessionId,
    message: ctx.trimmed,
    commandId: ctx.slashParsed?.cmd.id === "summarize" ? "summarize" : undefined,
    scope: ctx.effectiveScope,
    mode: deps.tutorMode,
    currentUnit: ctx.useUnit,
    selectedText: ctx.useSelection?.text,
    selectedUnitLabel: ctx.useSelection?.unitLabel,
    includeNotes: deps.includeNotes,
    studyMode: Boolean(deps.studyMode),
    escapeHatch: Boolean(opts?.escapeHatch),
    regenerate: Boolean(opts?.regenerate || opts?.regenerateMessageId),
    regenerateMessageId: opts?.regenerateMessageId || undefined,
    imageDataUrl: ctx.useImage || undefined,
    pageSnapshotDataUrl: effectivePageSnapshot || undefined,
    providerId: ctx.effectiveProviderId || undefined,
    locale: deps.locale,
    streamFormat: "events",
    runtimeOptions: ctx.effectiveRuntimeOpts,
    customSystemPrompt: deps.customSystemPrompt,
    pinnedContexts: ctx.usePinnedContexts.length > 0 ? ctx.usePinnedContexts : undefined,
    attachments: ctx.useAttachments.length > 0 ? ctx.useAttachments : undefined,
    editMessageId: opts?.editMessageId || undefined,
    studioContext: deps.studioContextRef.current,
  };
}

function parseStreamHeaders(
  res: Response,
  sessionId: string,
  tutorMode: TutorMode,
  setSessions: ReaderSendDeps["setSessions"]
): ChatCitation[] {
  let parsedCitations: ChatCitation[] = [];
  const citationsHeader = res.headers.get("X-Pagewise-Citations");
  if (citationsHeader) {
    try {
      parsedCitations = JSON.parse(decodeURIComponent(citationsHeader));
    } catch {
      // ignore
    }
  }
  const sessionTitleHeader = res.headers.get("X-Pagewise-Session-Title");
  if (sessionTitleHeader) {
    try {
      const decodedTitle = decodeURIComponent(sessionTitleHeader);
      if (decodedTitle) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId ? { ...s, title: decodedTitle, mode: tutorMode } : s
          )
        );
      }
    } catch {
      // ignore
    }
  }
  return parsedCitations;
}

async function reconcileSessionAfterStream(params: {
  deps: ReaderSendDeps;
  sessionId: string;
  signal: AbortSignal;
  reply: Awaited<ReturnType<typeof consumeChatReply>>;
  ctx: ResolvedSendContext;
  messagesSnapshot: ChatMessageItem[];
  restoreTurn: () => void;
  fetchFollowups: FetchFollowupsFn;
}): Promise<void> {
  const { deps, sessionId, signal, reply, ctx, messagesSnapshot, restoreTurn, fetchFollowups } =
    params;

  // Reconcile IDs and siblings before unlocking, including after a partial stream.
  const detail = await fetch(
    `/api/ai/sessions?sessionId=${encodeURIComponent(sessionId)}`,
    { signal }
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (signal.aborted || deps.activeSessionIdRef.current !== sessionId) return;
  if (reply.error && detail?.activeRuns?.length) {
    // The reader disconnected while the server was still generating.
    deps.setMessageRetry((value) => value + 1);
  }
  const replyPersisted = detail?.messages?.some(
    (m: ChatMessageItem) => m.id === reply.messageId
  );
  if (Array.isArray(detail?.messages) && !detail.activeRuns?.length && (!reply.visible || replyPersisted)) {
    deps.setMessages(detail.messages);
  }
  if (!reply.visible && !detail?.activeRuns?.length && !replyPersisted) {
    if (!detail?.messages) deps.setMessages(messagesSnapshot);
    restoreTurn();
    return;
  }
  if (ctx.isNormalTurn) {
    deps.setAttachedSelection((prev) => prev === ctx.useSelection ? null : prev);
    deps.setAttachedImage((prev) => (prev === ctx.useImage ? null : prev));
    deps.setAttachments((prev) => prev.filter((item) => !ctx.useAttachments.includes(item)));
    if (ctx.initialPageSnapshot) {
      deps.setPageSnapshot((prev) => prev === ctx.initialPageSnapshot ? null : prev);
      deps.setPageSnapshotUnit((prev) => prev === deps.pageSnapshotUnit ? null : prev);
    }
    deps.setScope((prev) =>
      prev === "selection" ? deps.lastNonSelectionScopeRef.current : prev
    );
  }
  if (!reply.error && reply.content.trim()) {
    void fetchFollowups(sessionId, ctx.trimmed, reply.content, deps.tutorMode);
  }
}

export async function executeReaderSend(
  deps: ReaderSendDeps,
  fetchFollowups: FetchFollowupsFn,
  textToSend: string,
  opts?: ReaderSendOptions
): Promise<void> {
  const ctx = resolveSendContext(deps, textToSend, opts);
  const sessionId = deps.activeSessionIdRef.current;
  if (
    !ctx.trimmed ||
    deps.isStreamingRef.current ||
    !sessionId ||
    deps.creatingSession.current ||
    deps.deletingSession.current
  ) {
    return;
  }

  const viewEpoch = deps.uploadEpochRef.current;
  const effectivePageSnapshot = await resolveVisionSnapshot(ctx, deps.onCaptureCurrentPage);
  if (
    viewEpoch !== deps.uploadEpochRef.current ||
    deps.activeSessionIdRef.current !== sessionId ||
    deps.isStreamingRef.current ||
    deps.branchSwitchRef.current
  ) {
    return;
  }
  if (opts?.claimQueueItem && !opts.claimQueueItem()) return;
  if (!opts?.regenerate && !opts?.regenerateMessageId) {
    deps.lastUserSelectionRef.current = ctx.useSelection ?? null;
  }

  deps.setErrorMsg(null);
  deps.setFollowups([]);
  deps.followupAbortRef.current?.abort();
  deps.isStreamingRef.current = true;
  deps.setStreaming(true);
  deps.setRunningSessionIds((prev) => {
    const next = new Set(prev);
    next.add(sessionId);
    return next;
  });
  deps.setFailedTurn(null);

  const previousInput = deps.input;
  const restoreTurn = () => {
    const draft = previousInput || (ctx.isNormalTurn ? textToSend : "");
    deps.setFailedTurn({ text: textToSend, draft, options: opts?.claimQueueItem ? { ...opts, claimQueueItem: undefined } : opts });
    if (ctx.isNormalTurn) deps.setInput((current) => current || draft);
  };
  if (ctx.isNormalTurn) {
    deps.drafts.clear(sessionDraftKey(sessionId));
    deps.setInput((current) => (current === deps.input ? "" : current));
  }

  const messagesSnapshot = deps.messagesRef.current;
  deps.beforeSendRef.current = messagesSnapshot;
  const ctrl = new AbortController();
  deps.abortControllerRef.current = ctrl;

  const tempUserId = `tmp-u-${Date.now()}`;
  const tempAssistantId = `tmp-a-${Date.now()}`;
  let liveAssistantId = tempAssistantId;
  const tempAssistantMsg: ChatMessageItem = {
    id: tempAssistantId,
    role: "assistant",
    content: "",
    citations: [],
  };
  applyOptimisticMessages(deps.setMessages, tempUserId, tempAssistantMsg, ctx, opts);

  try {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify(buildChatRequestBody(deps, sessionId, ctx, effectivePageSnapshot, opts)),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP ${res.status}`);
    }

    const parsedCitations = parseStreamHeaders(res, sessionId, deps.tutorMode, deps.setSessions);
    const reply = await consumeChatReply(res, {
      initialId: tempAssistantId,
      initialCitations: parsedCitations,
      locale: deps.locale,
      signal: ctrl.signal,
      onViewerNavigate: deps.onNavigate,
      onUiAction: (action) => deps.onUiActionRef.current?.(action),
      onSessionTitle: (title) => {
        deps.setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, title, mode: deps.tutorMode } : s))
        );
      },
      onUpdate(snapshot, userId) {
        const previousId = liveAssistantId;
        liveAssistantId = snapshot.id;
        deps.setMessages((prev) =>
          prev.map((m) => {
            if (m.id === tempUserId && userId) return { ...m, id: userId };
            return m.id === previousId ? { ...m, ...snapshot } : m;
          })
        );
        opts?.onStreamChunk?.();
      },
    });
    if (ctrl.signal.aborted) return;
    if (reply.error) deps.setErrorMsg(reply.error);

    await reconcileSessionAfterStream({
      deps, sessionId, signal: ctrl.signal, reply, ctx, messagesSnapshot, restoreTurn, fetchFollowups,
    });
  } catch (err) {
    if (ctrl.signal.aborted) return;
    deps.setErrorMsg(
      err instanceof Error ? err.message : translations[deps.locale].chatInterrupted
    );
    deps.setMessages(messagesSnapshot);
    restoreTurn();
  } finally {
    if (deps.abortControllerRef.current === ctrl) {
      deps.abortControllerRef.current = null;
      deps.beforeSendRef.current = null;
      deps.isStreamingRef.current = false;
      deps.setStreaming(false);
      deps.setRunningSessionIds((prev) => {
        const next = new Set(prev);
        next.delete(sessionId);
        return next;
      });
    }
  }
}

function resolveCommandRuntime(
  deps: ReaderSendDeps,
  parsedLeading: ReturnType<typeof extractLeadingSkillTokens> | null,
  slashParsed: ReturnType<typeof matchSlashCommand> | null
) {
  const mergedRuntimePatch: Partial<ChatRuntimeOptions> = {};
  if (parsedLeading?.commands.length) {
    for (const token of parsedLeading.commands) {
      const def =
        SLASH_COMMANDS.find((c) => c.command === token) ||
        deps.pluginCommands.find((c) => c.command === token);
      if (def && "runtimePatch" in def && def.runtimePatch) {
        Object.assign(mergedRuntimePatch, def.runtimePatch);
      }
      if (!def) mergedRuntimePatch.agenticTools = true;
    }
  } else if (slashParsed?.cmd.runtimePatch) {
    Object.assign(mergedRuntimePatch, slashParsed.cmd.runtimePatch);
  }
  const effectiveRuntimeOpts: ChatRuntimeOptions =
    Object.keys(mergedRuntimePatch).length > 0
      ? { ...deps.runtimeOptions, ...mergedRuntimePatch }
      : deps.runtimeOptions;
  return effectiveRuntimeOpts;
}
