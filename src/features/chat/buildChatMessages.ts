import { type ModelMessage } from "ai";
import { safeJsonParse } from "@/lib/utils";
import { supportsVisionModel } from "@/lib/ai/provider-factory";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import type { ChatRequestInput } from "./schemas";
import { noteHistoryText } from "./note-history";
import { buildWorkspaceMediaParts } from "./workspace-files";
import { buildAttachmentModelParts } from "./attachments";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatWorkspaceFileItem } from "./types";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";
import { prepareChatHistory } from "./prepareChatHistory";

const MAX_HISTORY_CHARS = 48_000;

interface BuildChatMessagesArgs {
  providerCfg: ResolvedProviderConfig;
  existingRows: ReturnType<typeof prepareChatHistory>["existingRows"];
  allowAgenticDocTools: boolean;
  parsed: ChatRequestInput;
  caps: ModelCapabilities;
  effectiveAttachments: ReturnType<typeof prepareChatHistory>["effectiveAttachments"];
  workspaceFiles: ChatWorkspaceFileItem[];
  parsedPageSnapshot: ParsedImageDataUrl | null;
}

export async function buildChatMessages({
  providerCfg, existingRows, allowAgenticDocTools, parsed, caps, effectiveAttachments,
  workspaceFiles, parsedPageSnapshot,
}: BuildChatMessagesArgs) {
  // Build bounded recent history (preserving past contextSnippets across turns)
  const boundedHistory: ModelMessage[] = [];
  let usedChars = 0;
  let historyImagesIncluded = 0;
  const supportsHistoryVision = supportsVisionModel(
    providerCfg.providerType,
    providerCfg.model,
    providerCfg
  );
  const candidateHistory = existingRows.slice(-24);
  let historyAttachmentsIncluded = 0;
  for (let i = candidateHistory.length - 1; i >= 0; i--) {
    const m = candidateHistory[i];
    const isLatestTurn = i === candidateHistory.length - 1;
    const content = m.role === "assistant" && allowAgenticDocTools
      ? noteHistoryText(m.content, m.partsJson)
      : m.contextSnippet
      ? `[Passage: "${m.contextSnippet.slice(0, 260)}"]\n${m.content}`
      : m.content;
    const visibleContent = isLatestTurn ? content : content.slice(0, 12_000);
    if (
      boundedHistory.length > 0 &&
      usedChars + visibleContent.length > MAX_HISTORY_CHARS
    ) {
      break;
    }
    let storedImage: ReturnType<typeof parseAndValidateImageDataUrl> | null = null;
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
        ? safeJsonParse<NonNullable<ChatRequestInput["attachments"]>>(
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

  // Ensure valid alternating roles for strict providers (e.g. Anthropic):
  // 1. Drop leading assistant messages
  while (boundedHistory.length > 0 && boundedHistory[0].role === "assistant") {
    boundedHistory.shift();
  }
  // 2. Merge consecutive messages with the same role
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
  boundedHistory.length = 0;
  boundedHistory.push(...normalizedHistory);

  // Attach multimodal files (images, PDF, audio, text/DOCX) on the latest user turn
  if (
    effectiveAttachments &&
    effectiveAttachments.length > 0 &&
    boundedHistory.length > 0
  ) {
    const lastIdx = boundedHistory.length - 1;
    const lastMsg = boundedHistory[lastIdx];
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
        boundedHistory[lastIdx] = {
          role: "user",
          content: [...baseParts, ...fileParts] as typeof lastMsg.content,
        };
      }
    }
  }

  // Attach workspace image/audio media parts on latest user turn when supported
  if (workspaceFiles.length > 0 && boundedHistory.length > 0) {
    const wsMediaParts = buildWorkspaceMediaParts(workspaceFiles, caps);
    const lastIdx = boundedHistory.length - 1;
    const lastMsg = boundedHistory[lastIdx];
    if (wsMediaParts.length > 0 && lastMsg && lastMsg.role === "user") {
      const baseParts =
        typeof lastMsg.content === "string"
          ? [{ type: "text" as const, text: lastMsg.content }]
          : [...lastMsg.content];
      boundedHistory[lastIdx] = {
        role: "user",
        content: [...baseParts, ...wsMediaParts] as typeof lastMsg.content,
      };
    }
  }

  // Attach live visual page snapshot (PDF/Slide) to the latest user turn when enabled
  if (parsedPageSnapshot && boundedHistory.length > 0) {
    const lastIdx = boundedHistory.length - 1;
    const lastMsg = boundedHistory[lastIdx];
    if (lastMsg && lastMsg.role === "user") {
      const snapshotCaption =
        parsed.locale === "vi"
          ? `[Ảnh chụp trực tiếp trang ${parsed.currentUnit} đang hiển thị trên trình đọc — hãy quan sát biểu đồ, bảng biểu, công thức và bố cục trên trang này]`
          : `[Live visual snapshot of page ${parsed.currentUnit} currently visible in the reader — inspect charts, tables, equations, and layout directly]`;
      const baseParts =
        typeof lastMsg.content === "string"
          ? [{ type: "text" as const, text: lastMsg.content }]
          : [...lastMsg.content];
      boundedHistory[lastIdx] = {
        role: "user",
        content: [
          ...baseParts,
          { type: "text", text: snapshotCaption },
          {
            type: "image",
            image: parsedPageSnapshot.buffer,
            mediaType: parsedPageSnapshot.mediaType,
          },
        ] as typeof lastMsg.content,
      };
    }
  }

  return { boundedHistory };
}
