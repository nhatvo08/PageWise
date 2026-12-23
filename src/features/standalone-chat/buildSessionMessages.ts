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

const MAX_HISTORY_CHARS = 56_000;

interface BuildSessionMessagesArgs {
  providerCfg: ResolvedProviderConfig;
  existingRows: ReturnType<typeof prepareSessionHistory>["existingRows"];
  combinedTools: Awaited<ReturnType<typeof resolveSessionSettings>>["combinedTools"];
  parsed: StandaloneStreamRequestInput;
  caps: ModelCapabilities;
  effectiveAttachments: ReturnType<typeof prepareSessionHistory>["effectiveAttachments"];
  workspaceFiles: ChatWorkspaceFileItem[];
}

export async function buildSessionMessages({
  providerCfg, existingRows, combinedTools, parsed, caps, effectiveAttachments,
  workspaceFiles,
}: BuildSessionMessagesArgs) {
  // Build bounded history
  const boundedHistory: ModelMessage[] = [];
  let usedChars = 0;
  let historyImagesIncluded = 0;
  const supportsHistoryVision = supportsVisionModel(
    providerCfg.providerType,
    providerCfg.model,
    providerCfg
  );

  const candidateHistory = existingRows.slice(-28);
  let historyAttachmentsIncluded = 0;
  for (let i = candidateHistory.length - 1; i >= 0; i--) {
    const m = candidateHistory[i];
    const isLatestTurn = i === candidateHistory.length - 1;
    const content = m.role === "assistant" && combinedTools.read_user_note
      ? noteHistoryText(m.content, m.partsJson)
      : m.content;
    const visibleContent = isLatestTurn ? content : content.slice(0, 16_000);
    if (
      boundedHistory.length > 0 &&
      usedChars + visibleContent.length > MAX_HISTORY_CHARS
    ) {
      break;
    }
    let storedImage: ReturnType<typeof parseAndValidateImageDataUrl> | null =
      null;
    if (
      supportsHistoryVision &&
      m.role === "user" &&
      m.imageDataUrl &&
      historyImagesIncluded < 2
    ) {
      try {
        storedImage = parseAndValidateImageDataUrl(m.imageDataUrl, parsed.locale);
      } catch {
        storedImage = null;
      }
    }
    const storedAtts =
      !isLatestTurn && m.role === "user" && historyAttachmentsIncluded < 3
        ? safeJsonParse<NonNullable<StandaloneStreamRequestInput["attachments"]>>(
            m.attachmentsJson,
            []
          )
        : [];
    const replayedAttParts =
      storedAtts.length > 0
        ? await buildAttachmentModelParts(
            storedAtts.slice(0, 2),
            caps,
            parsed.locale
          )
        : [];
    if (replayedAttParts.length > 0) {
      historyAttachmentsIncluded += replayedAttParts.length;
    }
    if (storedImage || replayedAttParts.length > 0) {
      if (storedImage) historyImagesIncluded += 1;
      const userParts: Array<
        | { type: "text"; text: string }
        | { type: "image"; image: Buffer; mediaType: string }
        | { type: "file"; data: Buffer; mediaType: string }
      > = [{ type: "text", text: visibleContent }];
      if (storedImage) {
        userParts.push({
          type: "image",
          image: storedImage.buffer,
          mediaType: storedImage.mediaType,
        });
      }
      userParts.push(...replayedAttParts);
      boundedHistory.unshift({
        role: "user",
        content: userParts,
      });
    } else {
      boundedHistory.unshift({
        role: m.role as "user" | "assistant",
        content: visibleContent,
      });
    }
    usedChars += visibleContent.length;
  }

  while (boundedHistory.length > 0 && boundedHistory[0].role === "assistant") {
    boundedHistory.shift();
  }

  // Merge consecutive identical roles
  const normalizedHistory: ModelMessage[] = [];
  for (const msg of boundedHistory) {
    const prev = normalizedHistory[normalizedHistory.length - 1];
    if (prev && prev.role === msg.role) {
      if (typeof prev.content === "string" && typeof msg.content === "string") {
        prev.content = `${prev.content}\n\n${msg.content}`;
      } else if (prev.role === "user" && msg.role === "user") {
        const prevParts =
          typeof prev.content === "string"
            ? [{ type: "text" as const, text: prev.content }]
            : prev.content;
        const msgParts =
          typeof msg.content === "string"
            ? [{ type: "text" as const, text: msg.content }]
            : msg.content;
        prev.content = [...prevParts, ...msgParts] as typeof prev.content;
      } else {
        normalizedHistory.push(msg);
      }
    } else {
      normalizedHistory.push(msg);
    }
  }

  // Attach multimodal files on latest user turn
  if (
    effectiveAttachments &&
    effectiveAttachments.length > 0 &&
    normalizedHistory.length > 0
  ) {
    const lastIdx = normalizedHistory.length - 1;
    const lastMsg = normalizedHistory[lastIdx];
    if (lastMsg && lastMsg.role === "user") {
      const fileParts = await buildAttachmentModelParts(
        effectiveAttachments,
        caps,
        parsed.locale
      );
      if (fileParts.length > 0) {
        const baseParts =
          typeof lastMsg.content === "string"
            ? [{ type: "text" as const, text: lastMsg.content }]
            : [...lastMsg.content];
        normalizedHistory[lastIdx] = {
          role: "user",
          content: [...baseParts, ...fileParts] as typeof lastMsg.content,
        };
      }
    }
  }

  // Attach workspace image/audio media parts on latest user turn when supported
  if (workspaceFiles.length > 0 && normalizedHistory.length > 0) {
    const wsMediaParts = buildWorkspaceMediaParts(workspaceFiles, caps);
    const lastIdx = normalizedHistory.length - 1;
    const lastMsg = normalizedHistory[lastIdx];
    if (wsMediaParts.length > 0 && lastMsg && lastMsg.role === "user") {
      const baseParts =
        typeof lastMsg.content === "string"
          ? [{ type: "text" as const, text: lastMsg.content }]
          : [...lastMsg.content];
      normalizedHistory[lastIdx] = {
        role: "user",
        content: [...baseParts, ...wsMediaParts] as typeof lastMsg.content,
      };
    }
  }

  // Prepare everything that can throw (decryption, provider setup, call

  return { normalizedHistory };
}
