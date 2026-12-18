"use client";

import React, { useState } from "react";
import {
  Check,
  X,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TocItem } from "@/lib/adapters/types";

interface TocEditorListProps {
  draft: TocItem[];
  totalUnits: number;
  currentUnit: number;
  saving: boolean;
  onChangeDraft: React.Dispatch<React.SetStateAction<TocItem[]>>;
  onSave: () => void;
  onCancel: () => void;
}

export function TocEditorList({
  draft,
  totalUnits,
  currentUnit,
  saving,
  onChangeDraft,
  onSave,
  onCancel,
}: TocEditorListProps) {
  const { t, locale } = useApp();
  const [unitDrafts, setUnitDrafts] = useState<Record<string, string>>({});

  const updateItem = (idx: number, patch: Partial<TocItem>) => {
    onChangeDraft((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const removeItem = (idx: number) => {
    const targetId = draft[idx]?.id;
    onChangeDraft((prev) => prev.filter((_, i) => i !== idx));
    if (targetId) {
      setUnitDrafts((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }
  };

  const addItemAtCurrent = () => {
    onChangeDraft((prev) => {
      const next: TocItem = {
        id: `manual-${Date.now()}-${prev.length + 1}`,
        title: locale === "en" ? "New section" : "Mục mới",
        unitIndex: Math.min(totalUnits, Math.max(1, currentUnit)),
        level: 1,
        source: "manual",
      };
      // Insert in unitIndex order
      const insertAt = prev.findIndex((i) => i.unitIndex > next.unitIndex);
      if (insertAt === -1) return [...prev, next];
      return [...prev.slice(0, insertAt), next, ...prev.slice(insertAt)];
    });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2">
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <button
          type="button"
          onClick={addItemAtCurrent}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <Plus className="h-3 w-3" />
          <span className="truncate">{t("tocAddItem")}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("tocCancel")}
          >
            <X className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {saving ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Check className="h-3 w-3" />
            )}
            <span>{t("tocSave")}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
        {draft.map((item, idx) => (
          <div
            key={item.id}
            className="rounded-lg border p-1.5 space-y-1"
            style={{
              marginLeft: `${Math.max(0, item.level - 1) * 8}px`,
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              type="text"
              maxLength={200}
              value={item.title}
              onChange={(e) => updateItem(idx, { title: e.target.value })}
              className="w-full bg-transparent text-xs font-medium outline-none border-b pb-0.5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={item.level <= 1}
                  onClick={() =>
                    updateItem(idx, { level: Math.max(1, item.level - 1) })
                  }
                  className="rounded border p-0.5 cursor-pointer disabled:opacity-30"
                  style={{ borderColor: "var(--border-subtle)" }}
                  title="Outdent"
                >
                  <ChevronLeft className="h-2.5 w-2.5" />
                </button>
                <span
                  className="font-mono px-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  H{item.level}
                </span>
                <button
                  type="button"
                  disabled={item.level >= 4}
                  onClick={() =>
                    updateItem(idx, { level: Math.min(4, item.level + 1) })
                  }
                  className="rounded border p-0.5 cursor-pointer disabled:opacity-30"
                  style={{ borderColor: "var(--border-subtle)" }}
                  title="Indent"
                >
                  <ChevronRight className="h-2.5 w-2.5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span style={{ color: "var(--text-muted)" }}>#</span>
                <input
                  type="number"
                  min={1}
                  max={totalUnits}
                  step={1}
                  value={
                    item.id in unitDrafts
                      ? unitDrafts[item.id]
                      : String(item.unitIndex)
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    setUnitDrafts((prev) => ({ ...prev, [item.id]: raw }));
                    const trimmed = raw.trim();
                    if (trimmed !== "") {
                      const num = Math.trunc(Number(trimmed));
                      if (Number.isFinite(num) && num >= 1 && num <= totalUnits) {
                        updateItem(idx, { unitIndex: num });
                      }
                    }
                  }}
                  onBlur={() => {
                    const raw = unitDrafts[item.id];
                    if (raw === undefined) return;
                    const trimmed = raw.trim();
                    const num = trimmed !== "" ? Math.trunc(Number(trimmed)) : NaN;
                    const clamped = Number.isFinite(num)
                      ? Math.min(totalUnits, Math.max(1, num))
                      : Math.min(totalUnits, Math.max(1, item.unitIndex));
                    updateItem(idx, { unitIndex: clamped });
                    setUnitDrafts((prev) => {
                      const next = { ...prev };
                      delete next[item.id];
                      return next;
                    });
                  }}
                  className="w-11 rounded border px-1 py-0.5 text-center font-mono outline-none"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="rounded p-0.5 cursor-pointer hover:text-red-500"
                  style={{ color: "var(--text-muted)" }}
                  title="Delete"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
