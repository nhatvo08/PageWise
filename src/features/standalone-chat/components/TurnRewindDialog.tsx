"use client";

import React, { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import type { TurnCheckpointRestoreScope, TurnCheckpointSummary } from "@/core";
import { dispatchTurnRewound } from "@/features/chat";
import { translations } from "@/lib/i18n/translations";

export interface TurnRewindDialogProps {
  open: boolean;
  sessionId: string;
  projectId?: string | null;
  checkpoint: TurnCheckpointSummary | null;
  locale: "vi" | "en";
  onClose: () => void;
}

export function TurnRewindDialog({
  open,
  sessionId,
  projectId,
  checkpoint,
  locale,
  onClose,
}: TurnRewindDialogProps) {
  const t = translations[locale];
  const [scope, setScope] = useState<TurnCheckpointRestoreScope>({
    conversation: true,
    sandbox: true,
    artifacts: true,
    notes: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !checkpoint) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/chat/sessions/${encodeURIComponent(sessionId)}/rewind`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checkpointId: checkpoint.id,
            projectId: projectId ?? null,
            restoreScope: scope,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        restoredPrompt?: string;
      };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      dispatchTurnRewound({
        sessionId,
        checkpointId: checkpoint.id,
        restoredPrompt: data.restoredPrompt,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.chatRewindFailed);
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<{
    key: keyof TurnCheckpointRestoreScope;
    label: string;
    available: boolean;
  }> = [
    { key: "conversation", label: t.chatRewindLayerConversation, available: true },
    { key: "sandbox", label: t.chatRewindLayerSandbox, available: checkpoint.hasSandboxSnapshot },
    { key: "artifacts", label: t.chatRewindLayerArtifacts, available: checkpoint.hasArtifactChanges },
    { key: "notes", label: t.chatRewindLayerNotes, available: checkpoint.hasNoteChanges },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.chatRewindTitle}
        className="w-full max-w-md rounded-2xl border p-4 shadow-2xl space-y-3.5 text-xs"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <RotateCcw className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>{t.chatRewindTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
          {t.chatRewindDesc}
        </p>

        {checkpoint.touchedTargets.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {checkpoint.touchedTargets.slice(0, 8).map((target) => (
              <span
                key={target}
                className="rounded-md border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                {target}
              </span>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          {rows.map((r) => (
            <label
              key={r.key}
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                opacity: r.available ? 1 : 0.55,
              }}
            >
              <span className="font-medium">{r.label}</span>
              <input
                type="checkbox"
                disabled={!r.available}
                checked={r.available && scope[r.key]}
                onChange={(e) =>
                  setScope((prev) => ({ ...prev, [r.key]: e.target.checked }))
                }
              />
            </label>
          ))}
        </div>

        {error && (
          <p className="text-[11px]" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-3 py-1.5 font-medium cursor-pointer"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            {locale === "vi" ? "Hủy" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.chatRewindConfirm}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
