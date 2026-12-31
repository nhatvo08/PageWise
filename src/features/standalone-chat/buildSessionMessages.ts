import { type ModelMessage } from "ai";
import { safeJsonParse } from "@/lib/utils";
import { supportsVisionModel } from "@/lib/ai/provider-factory";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { buildAttachmentModelParts, buildWorkspaceMediaParts, noteHistoryText } from "@/features/chat/server";
import type { StandaloneStreamRequestInput } from "./schemas";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatWorkspaceFileItem } from "@/features/chat";
import { prepareSessionHistory } from "./prepareSessionHistory";
import { resolveSessionSettings } from "./resolveSessionSettings";

const DEFAULT_MAX_HISTORY_CHARS = 56_000;

function resolveHistoryCharBudget(contextWindow?: number | null): number {
  if (!contextWindow || contextWindow < 8_192) return DEFAULT_MAX_HISTORY_CHARS;
  // Allocate ~40% of context window (at ~3.6 chars/token) to conversation history, bounded [56K..180K]
  return Math.max(
    DEFAULT_MAX_HISTORY_CHARS,
    Math.min(180_000, Math.round(contextWindow * 3.6 * 0.4))
  );
}

interface BuildSessionMessagesArgs {
  providerCfg: ResolvedProviderConfig;
  existingRows: ReturnType<typeof prepareSessionHistory>["existingRows"];
  combinedTools: Awaited<ReturnType<typeof resolveSessionSettings>>["combinedTools"];
  parsed: StandaloneStreamRequestInput;
  caps: ModelCapabilities;
  effectiveAttachments: ReturnType<typeof prepareSessionHistory>["effectiveAttachments"];
  workspaceFiles: ChatWorkspaceFileItem[];
}

type ExistingRow = ReturnType<typeof prepareSessionHistory>["existingRows"][number];
type AttachmentModelPart = Awaited<ReturnType<typeof buildAttachmentModelParts>>[number];
type WorkspaceMediaPart = ReturnType<typeof buildWorkspaceMediaParts>[number];

interface HistoryMediaState {
  imagesIncluded: number;
  attachmentsIncluded: number;
}

interface HistoryBuildContext {
  supportsHistoryVision: boolean;
  caps: ModelCapabilities;
  locale: "vi" | "en";
}

function parseStoredHistoryImage(
  m: ExistingRow,
  ctx: HistoryBuildContext,
  state: HistoryMediaState
) {
  if (!ctx.supportsHistoryVision || m.role !== "user" || !m.imageDataUrl || state.imagesIncluded >= 2) {
    return null;
  }
  try {
    return parseAndValidateImageDataUrl(m.imageDataUrl, ctx.locale);
  } catch {
    return null;
  }
}

async function buildHistoryModelMessage(
  m: ExistingRow,
  visibleContent: string,
  isLatestTurn: boolean,
  ctx: HistoryBuildContext,
  state: HistoryMediaState
): Promise<ModelMessage> {
  const storedImage = parseStoredHistoryImage(m, ctx, state);
  const storedAtts =
    !isLatestTurn && m.role === "user" && state.attachmentsIncluded < 3
      ? safeJsonParse<NonNullable<StandaloneStreamRequestInput["attachments"]>>(m.attachmentsJson, [])
      : [];
  const replayedAttParts =
    storedAtts.length > 0
      ? await buildAttachmentModelParts(storedAtts.slice(0, 2), ctx.caps, ctx.locale)
      : [];
  if (replayedAttParts.length > 0) {
    state.attachmentsIncluded += replayedAttParts.length;
  }
  if (!storedImage && replayedAttParts.length === 0) {
    return { role: m.role as "user" | "assistant", content: visibleContent };
  }
  if (storedImage) state.imagesIncluded += 1;
  const userParts: Array<
    | { type: "text"; text: string }
    | { type: "image"; image: Buffer; mediaType: string }
    | { type: "file"; data: Buffer; mediaType: string }
  > = [{ type: "text", text: visibleContent }];
  if (storedImage) {
    userParts.push({ type: "image", image: storedImage.buffer, mediaType: storedImage.mediaType });
  }
  userParts.push(...replayedAttParts);
  return { role: "user", content: userParts };
}

async function buildBoundedHistory(
  existingRows: ExistingRow[],
  hasReadUserNote: boolean,
  ctx: HistoryBuildContext,
  maxHistoryChars: number
): Promise<ModelMessage[]> {
  const boundedHistory: ModelMessage[] = [];
  let usedChars = 0;
  const candidateHistory = existingRows.slice(-36);
  const state: HistoryMediaState = { imagesIncluded: 0, attachmentsIncluded: 0 };

  for (let i = candidateHistory.length - 1; i >= 0; i--) {
    const m = candidateHistory[i];
    const isLatestTurn = i === candidateHistory.length - 1;
    const content =
      m.role === "assistant" && hasReadUserNote ? noteHistoryText(m.content, m.partsJson) : m.content;
    const visibleContent = isLatestTurn ? content : content.slice(0, 16_000);
    if (boundedHistory.length > 0 && usedChars + visibleContent.length > maxHistoryChars) {
      break;
    }
    const msg = await buildHistoryModelMessage(m, visibleContent, isLatestTurn, ctx, state);
    boundedHistory.unshift(msg);
    usedChars += visibleContent.length;
  }

  while (boundedHistory.length > 0 && boundedHistory[0].role === "assistant") {
    boundedHistory.shift();
  }
  return boundedHistory;
}

function mergeConsecutiveRoles(boundedHistory: ModelMessage[]): ModelMessage[] {
  const normalizedHistory: ModelMessage[] = [];
  for (const msg of boundedHistory) {
    const prev = normalizedHistory[normalizedHistory.length - 1];
    if (!prev || prev.role !== msg.role) {
      normalizedHistory.push(msg);
      continue;
    }
    if (typeof prev.content === "string" && typeof msg.content === "string") {
      prev.content = `${prev.content}\n\n${msg.content}`;
    } else if (prev.role === "user" && msg.role === "user") {
      const prevParts =
        typeof prev.content === "string" ? [{ type: "text" as const, text: prev.content }] : prev.content;
      const msgParts =
        typeof msg.content === "string" ? [{ type: "text" as const, text: msg.content }] : msg.content;
      prev.content = [...prevParts, ...msgParts] as typeof prev.content;
    } else {
      normalizedHistory.push(msg);
    }
  }
  return normalizedHistory;
}

function appendPartsToLastUserMessage(
  normalizedHistory: ModelMessage[],
  extraParts: Array<AttachmentModelPart | WorkspaceMediaPart>
) {
  if (extraParts.length === 0 || normalizedHistory.length === 0) return;
  const lastIdx = normalizedHistory.length - 1;
  const lastMsg = normalizedHistory[lastIdx];
  if (!lastMsg || lastMsg.role !== "user") return;
  const baseParts =
    typeof lastMsg.content === "string"
      ? [{ type: "text" as const, text: lastMsg.content }]
      : [...lastMsg.content];
  normalizedHistory[lastIdx] = {
    role: "user",
    content: [...baseParts, ...extraParts] as typeof lastMsg.content,
  };
}

export async function buildSessionMessages({
  providerCfg, existingRows, combinedTools, parsed, caps, effectiveAttachments,
  workspaceFiles,
}: BuildSessionMessagesArgs) {
  const supportsHistoryVision = supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg);
  const boundedHistory = await buildBoundedHistory(
    existingRows,
    Boolean(combinedTools.read_user_note),
    {
      supportsHistoryVision,
      caps,
      locale: parsed.locale,
    },
    resolveHistoryCharBudget(providerCfg.options?.contextWindow)
  );
  const normalizedHistory = mergeConsecutiveRoles(boundedHistory);

  const lastMsg = normalizedHistory[normalizedHistory.length - 1];
  if (effectiveAttachments && effectiveAttachments.length > 0 && lastMsg?.role === "user") {
    const fileParts = await buildAttachmentModelParts(effectiveAttachments, caps, parsed.locale);
    appendPartsToLastUserMessage(normalizedHistory, fileParts);
  }
  if (workspaceFiles.length > 0 && normalizedHistory.length > 0) {
    appendPartsToLastUserMessage(normalizedHistory, buildWorkspaceMediaParts(workspaceFiles, caps));
  }

  return { normalizedHistory };
}
