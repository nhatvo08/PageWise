"use client";

import React from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DraftCard } from "../types";

interface FlashcardAiGeneratorProps {
  currentUnit: number;
  totalUnits: number;
  aiSource: "unit" | "range" | "highlights" | "notes";
  aiStartUnit: number;
  aiEndUnit: number;
  aiStyle: "mixed" | "qa" | "cloze";
  aiCount: number;
  generating: boolean;
  drafts: DraftCard[];
  savingDrafts: boolean;
  onSourceChange: (v: "unit" | "range" | "highlights" | "notes") => void;
  onStartUnitChange: (v: number) => void;
  onEndUnitChange: (v: number) => void;
  onStyleChange: (v: "mixed" | "qa" | "cloze") => void;
  onCountChange: (v: number) => void;
  onGenerate: () => void;
  onDraftsChange: React.Dispatch<React.SetStateAction<DraftCard[]>>;
  onSaveDrafts: () => void;
  onClose: () => void;
}

interface AiGeneratorControlsProps {
  currentUnit: number;
  totalUnits: number;
  aiSource: "unit" | "range" | "highlights" | "notes";
  aiStartUnit: number;
  aiEndUnit: number;
  aiStyle: "mixed" | "qa" | "cloze";
  aiCount: number;
  generating: boolean;
  locale: "vi" | "en";
  cardsCountLabel: string;
  onSourceChange: (v: "unit" | "range" | "highlights" | "notes") => void;
  onStartUnitChange: (v: number) => void;
  onEndUnitChange: (v: number) => void;
  onStyleChange: (v: "mixed" | "qa" | "cloze") => void;
  onCountChange: (v: number) => void;
  onGenerate: () => void;
}

function AiGeneratorControls({
  currentUnit,
  totalUnits,
  aiSource,
  aiStartUnit,
  aiEndUnit,
  aiStyle,
  aiCount,
  generating,
  locale,
  cardsCountLabel,
  onSourceChange,
  onStartUnitChange,
  onEndUnitChange,
  onStyleChange,
  onCountChange,
  onGenerate,
}: AiGeneratorControlsProps) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <select
          value={aiSource}
          onChange={(e) =>
            onSourceChange(
              e.target.value as "unit" | "range" | "highlights" | "notes"
            )
          }
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="unit">
            {locale === "vi"
              ? `Mục hiện tại (${currentUnit})`
              : `Current unit (${currentUnit})`}
          </option>
          {totalUnits > 1 && (
            <option value="range">
              {locale === "vi" ? "Khoảng mục A→B" : "Unit range A→B"}
            </option>
          )}
          <option value="highlights">
            {locale === "vi" ? "Từ Highlights" : "From Highlights"}
          </option>
          <option value="notes">
            {locale === "vi" ? "Từ Ghi chú" : "From Notes"}
          </option>
        </select>

        <select
          value={aiStyle}
          onChange={(e) =>
            onStyleChange(e.target.value as "mixed" | "qa" | "cloze")
          }
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="mixed">
            {locale === "vi" ? "Hỗn hợp (Q&A + Cloze)" : "Mixed (Q&A + Cloze)"}
          </option>
          <option value="qa">Q&A</option>
          <option value="cloze">
            {locale === "vi" ? "Cloze điền khuyết" : "Cloze Deletion"}
          </option>
        </select>

        <select
          value={aiCount}
          onChange={(e) => onCountChange(Number(e.target.value))}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} {cardsCountLabel}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={generating}
          onClick={onGenerate}
          className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {generating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{locale === "vi" ? "Tạo bản xem trước" : "Preview Drafts"}</span>
        </button>
      </div>

      {aiSource === "range" && totalUnits > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <span style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Từ mục:" : "From:"}
          </span>
          <input
            type="number"
            min={1}
            max={totalUnits}
            value={aiStartUnit}
            onChange={(e) =>
              onStartUnitChange(
                Math.max(1, Math.min(totalUnits, Number(e.target.value) || 1))
              )
            }
            className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <span>→</span>
          <input
            type="number"
            min={aiStartUnit}
            max={totalUnits}
            value={aiEndUnit}
            onChange={(e) =>
              onEndUnitChange(
                Math.max(
                  aiStartUnit,
                  Math.min(totalUnits, Number(e.target.value) || aiStartUnit)
                )
              )
            }
            className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      )}
    </>
  );
}

function AiDraftCardItem({
  draft,
  idx,
  locale,
  onUpdate,
}: {
  draft: DraftCard;
  idx: number;
  locale: "vi" | "en";
  onUpdate: (idx: number, patch: Partial<DraftCard>) => void;
}) {
  return (
    <div
      className="rounded-lg border p-2.5 space-y-1.5 text-xs"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: draft.selected ? "var(--accent)" : "var(--border-subtle)",
        opacity: draft.selected ? 1 : 0.6,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
          <input
            type="checkbox"
            checked={draft.selected}
            onChange={(e) => onUpdate(idx, { selected: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {draft.cardType === "cloze" ? "Cloze" : "Q&A"}
          </span>
          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {draft.unitLabel}
          </span>
        </label>
        {draft.isDuplicate && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {locale === "vi" ? "Có thể trùng thẻ cũ" : "Possible duplicate"}
          </span>
        )}
      </div>
      <input
        value={draft.front}
        onChange={(e) => onUpdate(idx, { front: e.target.value })}
        className="w-full rounded border px-2 py-1 text-xs font-semibold outline-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      />
      <textarea
        rows={2}
        value={draft.back}
        onChange={(e) => onUpdate(idx, { back: e.target.value })}
        className="w-full rounded border px-2 py-1 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      />
    </div>
  );
}

export function FlashcardAiGenerator({
  currentUnit,
  totalUnits,
  aiSource,
  aiStartUnit,
  aiEndUnit,
  aiStyle,
  aiCount,
  generating,
  drafts,
  savingDrafts,
  onSourceChange,
  onStartUnitChange,
  onEndUnitChange,
  onStyleChange,
  onCountChange,
  onGenerate,
  onDraftsChange,
  onSaveDrafts,
  onClose,
}: FlashcardAiGeneratorProps) {
  const { t, locale } = useApp();
  const selectedDraftCount = drafts.filter((d) => d.selected).length;

  const updateDraft = (idx: number, patch: Partial<DraftCard>) => {
    onDraftsChange((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, ...patch } : d))
    );
  };

  return (
    <div
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between">
        <span
          className="text-xs font-semibold flex items-center gap-1.5"
          style={{ color: "var(--accent)" }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {locale === "vi"
              ? "Sinh thẻ thông minh (Xem trước & Chọn lọc)"
              : "Smart AI Flashcard Generator (Preview & Select)"}
          </span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <AiGeneratorControls
        currentUnit={currentUnit}
        totalUnits={totalUnits}
        aiSource={aiSource}
        aiStartUnit={aiStartUnit}
        aiEndUnit={aiEndUnit}
        aiStyle={aiStyle}
        aiCount={aiCount}
        generating={generating}
        locale={locale}
        cardsCountLabel={t("cardsCount")}
        onSourceChange={onSourceChange}
        onStartUnitChange={onStartUnitChange}
        onEndUnitChange={onEndUnitChange}
        onStyleChange={onStyleChange}
        onCountChange={onCountChange}
        onGenerate={onGenerate}
      />

      {drafts.length > 0 && (
        <div
          className="space-y-2 pt-2 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: "var(--text-secondary)" }}>
              {locale === "vi"
                ? `Chọn & chỉnh sửa thẻ muốn lưu (${selectedDraftCount}/${drafts.length}):`
                : `Review & edit cards to save (${selectedDraftCount}/${drafts.length}):`}
            </span>
            <button
              type="button"
              disabled={savingDrafts || selectedDraftCount === 0}
              onClick={onSaveDrafts}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {savingDrafts ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Check className="h-3 w-3" />
              )}
              <span>
                {locale === "vi"
                  ? `Lưu ${selectedDraftCount} thẻ`
                  : `Save ${selectedDraftCount} cards`}
              </span>
            </button>
          </div>

          {drafts.map((draft, idx) => (
            <AiDraftCardItem
              key={idx}
              draft={draft}
              idx={idx}
              locale={locale}
              onUpdate={updateDraft}
            />
          ))}
        </div>
      )}
    </div>
  );
}
