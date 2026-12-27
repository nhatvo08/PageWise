"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import type { ChatActionCardPart, WorkspaceProposalAction } from "../types";
import { SAFE_CREATE_WORKSPACE_KINDS, getHeaderInfo } from "./workspace-proposals";
import {
  getWorkspaceApplyLabel,
  notifyWorkspaceActionSaved,
  WorkspaceProposalDetails,
} from "./WorkspaceActionCardParts";
export { isWorkspaceProposalData } from "./workspace-proposals";

interface WorkspaceActionCardProps {
  part: ChatActionCardPart;
  data: WorkspaceProposalAction;
  messageId: string;
  locale: "vi" | "en";
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

type CardStatus = "pending" | "saving" | "saved" | "dismissed" | "error";

function resolveInitialStatus(partStatus: ChatActionCardPart["status"]): CardStatus {
  if (partStatus === "saved") return "saved";
  if (partStatus === "dismissed") return "dismissed";
  return "pending";
}

function isActionLocked(status: CardStatus, streaming?: boolean): boolean {
  return status === "saving" || status === "saved" || status === "dismissed" || Boolean(streaming);
}

export const WorkspaceActionCard = React.memo(function WorkspaceActionCard({
  part,
  data,
  messageId,
  locale,
  streaming,
  autoApproveSafeWrites = false,
  onFlashcardsSaved,
  onHighlightSaved,
  onCourseStudioSaved,
}: WorkspaceActionCardProps) {
  const [status, setStatus] = useState<CardStatus>(() => resolveInitialStatus(part.status));
  const [errorText, setErrorText] = useState<string | null>(null);
  const autoApprovedRef = useRef(false);

  useEffect(() => {
    if (part.status === "saved" || part.status === "dismissed") {
      setStatus(part.status);
    }
  }, [part.status]);

  const handleApprove = useCallback(async () => {
    if (isActionLocked(status, streaming)) return;
    setStatus("saving");
    setErrorText(null);
    try {
      const res = await fetch("/api/chat/workspace-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, cardId: part.id, locale }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const result = (await res.json().catch(() => ({}))) as { targetId?: string };
      notifyWorkspaceActionSaved(data.kind, result.targetId, {
        onFlashcardsSaved,
        onHighlightSaved,
        onCourseStudioSaved,
      });
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "Action failed");
    }
  }, [
    data.kind, locale, messageId, onCourseStudioSaved, onFlashcardsSaved,
    onHighlightSaved, part.id, status, streaming,
  ]);

  const handleDismiss = async () => {
    if (isActionLocked(status, streaming)) return;
    setStatus("saving");
    try {
      const res = await fetch("/api/chat/action-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, cardId: part.id, action: "dismiss" }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus("dismissed");
    } catch {
      setStatus("pending");
      setErrorText(
        locale === "vi" ? "Không thể bỏ qua đề xuất này." : "Failed to dismiss proposal."
      );
    }
  };

  useEffect(() => {
    if (
      autoApproveSafeWrites &&
      !streaming &&
      status === "pending" &&
      !autoApprovedRef.current &&
      SAFE_CREATE_WORKSPACE_KINDS.has(data.kind)
    ) {
      autoApprovedRef.current = true;
      void handleApprove();
    }
  }, [autoApproveSafeWrites, data.kind, handleApprove, status, streaming]);

  const header = getHeaderInfo(data, locale);

  if (status === "dismissed") {
    return (
      <div
        className="my-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
        }}
      >
        {header.icon}
        <span className="truncate">{header.title}</span>
        <span>·</span>
        <span>{locale === "vi" ? "Đã bỏ qua" : "Dismissed"}</span>
      </div>
    );
  }

  const borderColor =
    status === "saved"
      ? "var(--accent)"
      : header.isDestructive
        ? "var(--danger)"
        : "var(--border-strong)";

  return (
    <div
      className="my-2.5 rounded-xl border p-3 text-xs space-y-2"
      style={{ backgroundColor: "var(--bg-primary)", borderColor }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 font-semibold text-[11.5px] min-w-0"
          style={{ color: header.isDestructive ? "var(--danger)" : "var(--accent)" }}
        >
          {header.icon}
          <span className="truncate">{header.title}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {status !== "saved" && !streaming && (
            <button
              type="button"
              onClick={() => void handleDismiss()}
              disabled={status === "saving"}
              className="inline-flex items-center rounded-lg px-1.5 py-1 text-[11px] cursor-pointer opacity-70 hover:opacity-100 disabled:opacity-40"
              style={{ color: "var(--text-muted)" }}
              title={locale === "vi" ? "Bỏ qua" : "Dismiss"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(streaming) || status === "saving" || status === "saved"}
            onClick={() => void handleApprove()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-70"
            style={{
              backgroundColor:
                status === "saved"
                  ? "var(--accent-soft)"
                  : header.isDestructive
                    ? "var(--danger)"
                    : "var(--accent)",
              color: status === "saved" ? "var(--accent)" : "#fff",
            }}
          >
            {status === "saving" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : status === "saved" ? (
              <Check className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>{getWorkspaceApplyLabel(status, Boolean(header.isDestructive), locale)}</span>
          </button>
        </div>
      </div>

      <WorkspaceProposalDetails data={data} locale={locale} />

      {errorText && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {errorText}
        </p>
      )}
    </div>
  );
});
