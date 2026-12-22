"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AtSign, Gauge, Layers, Minimize2, StickyNote, X } from "lucide-react";
import type { ChatAttachmentItem, ChatMessageItem, PinnedContextItem } from "../types";

interface ContextMeterPopoverProps {
  messages: ChatMessageItem[];
  pinnedContexts: PinnedContextItem[];
  attachments: ChatAttachmentItem[];
  scope: "selection" | "unit" | "book";
  currentUnit: number;
  includeNotes: boolean;
  followPage: boolean;
  contextWindow?: number | null;
  sessionId?: string;
  locale: "vi" | "en";
  onRemovePinnedContext?: (id: string) => void;
  onClearAllPinnedContexts?: () => void;
  onCompacted?: () => void;
}

function estimateTokensFromChars(chars: number): number {
  return Math.max(0, Math.round(chars / 3.8));
}

function formatCompactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const ContextMeterPopover = React.memo(function ContextMeterPopover({
  messages,
  pinnedContexts,
  attachments,
  scope,
  currentUnit,
  includeNotes,
  followPage,
  contextWindow,
  sessionId,
  locale,
  onRemovePinnedContext,
  onClearAllPinnedContexts,
  onCompacted,
}: ContextMeterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const [compactNotice, setCompactNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const stats = useMemo(() => {
    const lastAssistantWithUsage = [...messages]
      .reverse()
      .find(
        (m) =>
          m.role === "assistant" &&
          typeof m.meta?.inputTokens === "number" &&
          m.meta.inputTokens > 0
      );

    const historyChars = messages
      .slice(-24)
      .reduce((acc, m) => acc + m.content.length, 0);
    const historyTokens = estimateTokensFromChars(historyChars);
    const baseSystemTokens =
      900 +
      (followPage ? 650 : 0) +
      (scope === "book" ? 2400 : 900) +
      (includeNotes ? 950 : 0) +
      pinnedContexts.length * 550 +
      attachments.length * 1200;

    const lastBudget = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.meta?.contextBudget)
      ?.meta?.contextBudget;

    const estimatedTotal =
      lastBudget?.totalEstimatedTokens && lastBudget.totalEstimatedTokens > 0
        ? lastBudget.totalEstimatedTokens
        : lastAssistantWithUsage?.meta?.inputTokens &&
            lastAssistantWithUsage.meta.inputTokens > historyTokens
          ? lastAssistantWithUsage.meta.inputTokens +
            pinnedContexts.length * 350 +
            attachments.length * 800
          : historyTokens + baseSystemTokens;

    const limit =
      typeof contextWindow === "number" && contextWindow >= 1024
        ? contextWindow
        : lastBudget?.contextWindow ?? 128_000;
    const pct = Math.min(100, Math.round((estimatedTotal / limit) * 100));

    return {
      estimatedTotal,
      limit,
      pct,
      historyTokens,
      offloadedOutputs: lastBudget?.offloadedOutputs ?? 0,
    };
  }, [
    attachments.length,
    contextWindow,
    followPage,
    includeNotes,
    messages,
    pinnedContexts.length,
    scope,
  ]);

  const meterColor =
    stats.pct >= 85
      ? "var(--danger)"
      : stats.pct >= 65
        ? "#d97706"
        : "var(--accent)";

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-mono cursor-pointer transition-colors hover:opacity-90"
        style={{
          backgroundColor: open ? "var(--accent-soft)" : "var(--bg-primary)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: stats.pct >= 85 ? "var(--danger)" : "var(--text-secondary)",
        }}
        title={
          locale === "vi"
            ? "Xem mức dùng Context Window & ngữ cảnh AI đang đọc"
            : "Inspect Context Window usage & active AI context"
        }
      >
        <Gauge className="h-3 w-3 shrink-0" style={{ color: meterColor }} />
        <span>
          {formatCompactTokens(stats.estimatedTotal)}/{formatCompactTokens(stats.limit)}
        </span>
      </button>

      {open && (
        <div
          className="absolute bottom-full right-0 mb-2 z-40 w-72 rounded-xl border p-3 shadow-xl space-y-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[11.5px]">
              {locale === "vi" ? "Ngữ cảnh & Context Window" : "Context Inspector"}
            </span>
            <span className="font-mono text-[10.5px]" style={{ color: meterColor }}>
              ~{stats.pct}%
            </span>
          </div>

          <div
            className="h-1.5 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(4, stats.pct)}%`,
                backgroundColor: meterColor,
              }}
            />
          </div>

          <div
            className="space-y-1 text-[11px]"
            style={{ color: "var(--text-secondary)" }}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3 w-3" />
                {locale === "vi" ? "Phạm vi đọc" : "Scope"}
              </span>
              <span className="font-medium">
                {scope === "book"
                  ? locale === "vi"
                    ? "Toàn tài liệu"
                    : "Whole doc"
                  : scope === "selection"
                    ? locale === "vi"
                      ? "Đoạn chọn"
                      : "Selection"
                    : locale === "vi"
                      ? `Trang ${currentUnit}`
                      : `Unit ${currentUnit}`}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>{locale === "vi" ? "Theo dõi trang đang xem" : "Live page sync"}</span>
              <span className="font-medium">
                {followPage
                  ? locale === "vi"
                    ? `Bật (Trang ${currentUnit})`
                    : `On (Unit ${currentUnit})`
                  : locale === "vi"
                    ? "Tắt"
                    : "Off"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <StickyNote className="h-3 w-3" />
                {locale === "vi" ? "Ghi chú cá nhân" : "Personal notes"}
              </span>
              <span className="font-medium">
                {includeNotes
                  ? locale === "vi"
                    ? "Đang kèm"
                    : "Included"
                  : locale === "vi"
                    ? "Không"
                    : "Off"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>{locale === "vi" ? "Lịch sử hội thoại" : "Conversation turns"}</span>
              <span className="font-mono text-[10.5px]">
                {messages.length} ({formatCompactTokens(stats.historyTokens)} tok)
              </span>
            </div>

            {stats.offloadedOutputs > 0 && (
              <div className="flex items-center justify-between">
                <span>{locale === "vi" ? "Kết quả tool đã offload" : "Offloaded tool outputs"}</span>
                <span className="font-mono text-[10.5px]">
                  {stats.offloadedOutputs}
                </span>
              </div>
            )}
          </div>

          {sessionId && messages.length > 4 && (
            <div
              className="pt-2 border-t flex items-center justify-between gap-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                disabled={compacting}
                onClick={async () => {
                  setCompacting(true);
                  setCompactNotice(null);
                  try {
                    const res = await fetch("/api/chat/sessions/compact", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ sessionId, locale }),
                    });
                    if (res.ok) {
                      setCompactNotice(
                        locale === "vi" ? "Đã nén ngữ cảnh" : "Context compacted"
                      );
                      onCompacted?.();
                    }
                  } finally {
                    setCompacting(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Minimize2 className="h-3 w-3" />
                {compacting
                  ? locale === "vi"
                    ? "Đang nén..."
                    : "Compacting..."
                  : locale === "vi"
                    ? "Nén ngữ cảnh"
                    : "Compact context"}
              </button>
              {compactNotice && (
                <span
                  className="text-[10px]"
                  style={{ color: "var(--accent)" }}
                >
                  {compactNotice}
                </span>
              )}
            </div>
          )}

          {pinnedContexts.length > 0 && (
            <div
              className="pt-2 border-t space-y-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between text-[10.5px]">
                <span
                  className="font-semibold inline-flex items-center gap-1"
                  style={{ color: "var(--accent)" }}
                >
                  <AtSign className="h-3 w-3" />
                  {locale === "vi"
                    ? `Đang ghim (${pinnedContexts.length})`
                    : `Pinned (${pinnedContexts.length})`}
                </span>
                {onClearAllPinnedContexts && (
                  <button
                    type="button"
                    onClick={onClearAllPinnedContexts}
                    className="text-[10px] underline cursor-pointer opacity-75 hover:opacity-100"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi" ? "Bỏ ghim hết" : "Clear all"}
                  </button>
                )}
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {pinnedContexts.map((pin) => (
                  <div
                    key={pin.id}
                    className="flex items-center justify-between gap-1.5 rounded-md px-2 py-1 text-[10.5px]"
                    style={{ backgroundColor: "var(--bg-secondary)" }}
                  >
                    <span className="truncate">{pin.label}</span>
                    {onRemovePinnedContext && (
                      <button
                        type="button"
                        onClick={() => onRemovePinnedContext(pin.id)}
                        className="cursor-pointer opacity-60 hover:opacity-100 shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
