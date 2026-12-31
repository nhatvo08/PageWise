"use client";

import type { Dispatch, SetStateAction } from "react";
import { consumeChatReply } from "../stream-reply";
import type { HarnessStatefulResumeDetail } from "../harness-events";
import type { ChatMessageMeta, ChatMessagePart } from "../types";

export interface StatefulContinuableMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  parts?: ChatMessagePart[];
  meta?: ChatMessageMeta;
}

function updateAnsweredQuestionPart(
  parts: ChatMessagePart[],
  answered?: HarnessStatefulResumeDetail["answeredQuestion"]
): ChatMessagePart[] {
  if (!answered) return parts;
  return parts.map((p) => {
    if (
      p.type === "ask-question" &&
      p.id === answered.partId &&
      p.runId === answered.runId
    ) {
      return {
        ...p,
        status: answered.status,
        answers: answered.answers,
      };
    }
    return p;
  });
}

function mergeDistinctParts(
  baseParts: ChatMessagePart[],
  incomingParts: ChatMessagePart[]
): ChatMessagePart[] {
  const existingKeys = new Set(
    baseParts
      .map((p) => ("id" in p && typeof p.id === "string" ? `${p.type}:${p.id}` : null))
      .filter((k): k is string => Boolean(k))
  );
  const appended = incomingParts.filter((p) => {
    if ("id" in p && typeof p.id === "string") {
      return !existingKeys.has(`${p.type}:${p.id}`);
    }
    return true;
  });
  return [...baseParts, ...appended];
}

/**
 * Consumes an in-place stateful continuation NDJSON stream and merges streamed
 * reasoning, tool calls, follow-up questions, and text directly onto the target
 * assistant message row without creating any synthetic user chat bubble.
 */
export async function consumeStatefulContinuationStream<
  T extends StatefulContinuableMessage,
>(args: {
  detail: HarnessStatefulResumeDetail;
  locale: "vi" | "en";
  signal: AbortSignal;
  setMessages: Dispatch<SetStateAction<T[]>>;
  onChunk?: () => void;
}): Promise<{ error?: string }> {
  const { detail, locale, signal, setMessages, onChunk } = args;
  let response = detail.response;
  if (!response) {
    response = await fetch(detail.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(detail.body),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(data?.error || `HTTP ${response.status}`);
    }
  }

  const targetAssistantId =
    detail.assistantMessageId ||
    response.headers.get("X-Pagewise-Assistant-Id") ||
    "";

  let baseSnapshot: {
    id: string;
    content: string;
    parts: ChatMessagePart[];
    meta?: ChatMessageMeta;
  } | null = null;

  // Immediately update the answered AskQuestionCard part in state and capture base snapshot
  setMessages((prev) =>
    prev.map((msg) => {
      const matchesById = Boolean(targetAssistantId && msg.id === targetAssistantId);
      const matchesByRun =
        !matchesById &&
        msg.role === "assistant" &&
        Boolean(
          msg.parts?.some(
            (p) =>
              (p.type === "ask-question" || p.type === "plan-proposal" || p.type === "approval-prompt") &&
              p.runId === detail.runId
          )
        );
      if (!matchesById && !matchesByRun) return msg;
      const updatedParts = updateAnsweredQuestionPart(
        msg.parts ?? [],
        detail.answeredQuestion
      );
      baseSnapshot = {
        id: msg.id,
        content: msg.content,
        parts: updatedParts,
        meta: msg.meta,
      };
      return { ...msg, parts: updatedParts };
    })
  );

  const resolvedId = baseSnapshot ? (baseSnapshot as { id: string }).id : targetAssistantId;

  const reply = await consumeChatReply(response, {
    initialId: resolvedId,
    locale,
    signal,
    onUpdate(snapshot) {
      setMessages((prev) =>
        prev.map((msg) => {
          const isTarget =
            (resolvedId && msg.id === resolvedId) ||
            (!resolvedId && snapshot.id && msg.id === snapshot.id);
          if (!isTarget) return msg;

          const base = baseSnapshot ?? {
            id: msg.id,
            content: msg.content,
            parts: updateAnsweredQuestionPart(msg.parts ?? [], detail.answeredQuestion),
            meta: msg.meta,
          };
          baseSnapshot = base;

          const mergedContent = [base.content.trim(), snapshot.content.trim()]
            .filter(Boolean)
            .join("\n\n");
          const mergedParts = mergeDistinctParts(base.parts, snapshot.parts ?? []);
          const mergedMeta: ChatMessageMeta = {
            ...base.meta,
            ...snapshot.meta,
            inputTokens: (base.meta?.inputTokens ?? 0) + (snapshot.meta?.inputTokens ?? 0),
            outputTokens: (base.meta?.outputTokens ?? 0) + (snapshot.meta?.outputTokens ?? 0),
            totalTokens: (base.meta?.totalTokens ?? 0) + (snapshot.meta?.totalTokens ?? 0),
            durationMs: (base.meta?.durationMs ?? 0) + (snapshot.meta?.durationMs ?? 0),
          };
          return {
            ...msg,
            content: mergedContent,
            parts: mergedParts,
            meta: mergedMeta,
          };
        })
      );
      onChunk?.();
    },
  });

  return { error: reply.error };
}
