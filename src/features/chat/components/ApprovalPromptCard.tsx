"use client";

import React, { useState } from "react";
import { Check, ShieldAlert, ShieldCheck, X } from "lucide-react";
import type { ChatApprovalPromptPart } from "../types";

export interface ApprovalPromptCardProps {
  part: ChatApprovalPromptPart;
  locale?: "vi" | "en";
  onResolved?: (
    runId: string,
    decision: "approve" | "reject" | "approve_always"
  ) => void;
}

export const ApprovalPromptCard = React.memo(function ApprovalPromptCard({
  part,
  locale = "vi",
  onResolved,
}: ApprovalPromptCardProps) {
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">(
    part.status
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDecision = async (
    decision: "approve" | "reject" | "approve_always"
  ) => {
    if (busy || status !== "pending") return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/chat/runs/${encodeURIComponent(part.runId)}/resume`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, approvalId: part.id }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setStatus(decision === "reject" ? "rejected" : "approved");
      onResolved?.(part.runId, decision);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể gửi quyết định phê duyệt."
            : "Failed to submit approval decision."
      );
    } finally {
      setBusy(false);
    }
  };

  const isDangerous = part.approval.riskLevel === "dangerous";

  return (
    <div
      className="rounded-lg border px-3 py-2 space-y-2 text-[11.5px]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor:
          status === "pending"
            ? isDangerous
              ? "var(--danger)"
              : "var(--accent)"
            : "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isDangerous ? (
            <ShieldAlert
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--danger)" }}
            />
          ) : (
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
          )}
          <span
            className="font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {part.approval.label}
          </span>
        </div>
        <span
          className="rounded-full px-1.5 py-0.5 text-[10px] font-medium shrink-0"
          style={{
            backgroundColor:
              status === "approved"
                ? "rgba(16,185,129,0.14)"
                : status === "rejected"
                  ? "rgba(239,68,68,0.14)"
                  : "var(--bg-secondary)",
            color:
              status === "approved"
                ? "#10b981"
                : status === "rejected"
                  ? "var(--danger)"
                  : isDangerous
                    ? "var(--danger)"
                    : "var(--text-secondary)",
          }}
        >
          {status === "approved"
            ? locale === "vi"
              ? "Đã duyệt"
              : "Approved"
            : status === "rejected"
              ? locale === "vi"
                ? "Đã từ chối"
                : "Rejected"
              : isDangerous
                ? locale === "vi"
                  ? "Cần xác nhận (Rủi ro cao)"
                  : "High-risk approval"
                : locale === "vi"
                  ? "Chờ duyệt"
                  : "Awaiting approval"}
        </span>
      </div>

      {part.approval.args && Object.keys(part.approval.args).length > 0 && (
        <pre
          className="max-h-24 overflow-auto pw-chat-scroll-subtle rounded p-1.5 text-[10px] font-mono whitespace-pre-wrap break-words"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-secondary)",
          }}
        >
          {JSON.stringify(part.approval.args, null, 2)}
        </pre>
      )}

      {error && (
        <p className="text-[10.5px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      {status === "pending" && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDecision("approve")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "#fff",
            }}
          >
            <Check className="h-3 w-3" />
            {locale === "vi" ? "Duyệt" : "Approve"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDecision("approve_always")}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {locale === "vi" ? "Luôn duyệt tool này" : "Always allow"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDecision("reject")}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "transparent",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-3 w-3" />
            {locale === "vi" ? "Từ chối" : "Reject"}
          </button>
        </div>
      )}
    </div>
  );
});
