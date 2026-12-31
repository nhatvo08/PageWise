"use client";

import React, { useState } from "react";
import { Check, CheckCircle2, ClipboardList, Play, RotateCcw, X, Zap } from "lucide-react";
import type { ChatInteractivePlanPart } from "../types";
import { dispatchHarnessAutoResume } from "../harness-events";

export interface InteractivePlanCardProps {
  part: ChatInteractivePlanPart;
  locale?: "vi" | "en";
}

export const InteractivePlanCard = React.memo(function InteractivePlanCard({
  part,
  locale = "vi",
}: InteractivePlanCardProps) {
  const isVi = locale === "vi";
  const [status, setStatus] = useState(part.plan.status);
  const [feedback, setFeedback] = useState(part.plan.userFeedback ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (
    decision: "approve" | "reject" | "revise",
    nextMode: "guided" | "autonomous" = "guided"
  ) => {
    if (busy || status !== "pending") return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/chat/runs/${encodeURIComponent(part.runId)}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "plan",
            planId: part.plan.id,
            decision,
            nextMode,
            feedback: feedback.trim() || undefined,
            streamContinuation: false,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        checkpoint?: { sessionId?: string };
        autoResumePrompt?: string;
      };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setStatus(decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "pending");
      if (decision !== "reject" && data.autoResumePrompt) {
        dispatchHarnessAutoResume({
          runId: part.runId,
          sessionId: data.checkpoint?.sessionId ?? null,
          prompt: data.autoResumePrompt,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không thể xử lý quyết định kế hoạch."
            : "Failed to submit plan decision."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="my-2.5 rounded-2xl border p-3.5 text-xs not-prose space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: status === "pending" ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardList className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <div className="min-w-0">
            <div className="font-semibold text-[13px] truncate" style={{ color: "var(--text-primary)" }}>
              {part.plan.title}
            </div>
            {part.plan.summary && (
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                {part.plan.summary}
              </p>
            )}
          </div>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0"
          style={{
            backgroundColor:
              status === "approved"
                ? "rgba(16,185,129,0.14)"
                : status === "rejected"
                  ? "rgba(239,68,68,0.14)"
                  : "var(--accent-soft)",
            color:
              status === "approved"
                ? "#10b981"
                : status === "rejected"
                  ? "var(--danger)"
                  : "var(--accent)",
          }}
        >
          {status === "approved"
            ? isVi
              ? "Đã duyệt"
              : "Approved"
            : status === "rejected"
              ? isVi
                ? "Đã hủy"
                : "Rejected"
              : isVi
                ? "Chờ duyệt kế hoạch"
                : "Plan Review"}
        </span>
      </div>

      <ol className="space-y-1.5 pl-1">
        {part.plan.steps.map((step, idx) => (
          <li
            key={step.id || idx}
            className="flex items-start gap-2 rounded-xl border px-2.5 py-1.5"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span
              className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-mono font-semibold"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-[11.5px]" style={{ color: "var(--text-primary)" }}>
                {step.title}
              </div>
              {step.detail && (
                <div className="text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {step.detail}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>

      {status === "pending" && (
        <input
          type="text"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={
            isVi
              ? "Ghi chú thêm hoặc yêu cầu sửa kế hoạch (tùy chọn)..."
              : "Optional note or requested revision..."
          }
          className="w-full rounded-lg border px-2.5 py-1.5 text-[11.5px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      )}

      {error && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      {status === "pending" ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide("approve", "guided")}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            <Play className="h-3 w-3" />
            <span>{isVi ? "Duyệt & Chạy (Guided)" : "Approve & Run (Guided)"}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide("approve", "autonomous")}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <Zap className="h-3 w-3" style={{ color: "var(--accent)" }} />
            <span>{isVi ? "Duyệt & Tự chạy (Auto)" : "Approve & Auto-Run"}</span>
          </button>
          {feedback.trim() && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide("revise")}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-50"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Sửa kế hoạch" : "Revise"}</span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide("reject")}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-50"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-3 w-3" />
            <span>{isVi ? "Hủy" : "Reject"}</span>
          </button>
        </div>
      ) : status === "approved" ? (
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "#10b981" }}>
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{isVi ? "Kế hoạch đã được phê duyệt." : "Plan approved."}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
          <Check className="h-3.5 w-3.5" />
          <span>{isVi ? "Kế hoạch đã hủy." : "Plan rejected."}</span>
        </div>
      )}
    </div>
  );
});
