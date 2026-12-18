"use client";

import {
  MapPin,
  FilePlus2,
  Layers,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { HighlightColor, HighlightItem } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";

export const HIGHLIGHT_COLOR_SWATCH: Record<HighlightColor, string> = {
  yellow: "#facc15",
  green: "#4ade80",
  blue: "#60a5fa",
  pink: "#f472b6",
  purple: "#a78bfa",
};

const COLOR_LABEL_KEY: Record<HighlightColor, TranslationKey> = {
  yellow: "colorYellow",
  green: "colorGreen",
  blue: "colorBlue",
  pink: "colorPink",
  purple: "colorPurple",
};

interface HighlightCardProps {
  highlight: HighlightItem;
  isEditing: boolean;
  draftNote: string;
  onDraftNoteChange: (val: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveNote: () => void;
  onChangeColor: (color: HighlightColor) => void;
  onConvertToNote: () => void;
  onCreateFlashcard: () => void;
  onDelete: () => void;
  onNavigate: (unitIndex: number, snippet?: string) => void;
}

export function HighlightCard({
  highlight: hl,
  isEditing,
  draftNote,
  onDraftNoteChange,
  onStartEdit,
  onCancelEdit,
  onSaveNote,
  onChangeColor,
  onConvertToNote,
  onCreateFlashcard,
  onDelete,
  onNavigate,
}: HighlightCardProps) {
  const { t, locale } = useApp();
  const unitFallback =
    locale === "vi" ? `Mục ${hl.unitIndex}` : `Section ${hl.unitIndex}`;

  return (
    <div
      id={`pw-hl-${hl.id}`}
      className="rounded-xl border p-3 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: isEditing ? "var(--accent)" : "var(--border-subtle)",
        borderLeftWidth: "4px",
        borderLeftColor:
          HIGHLIGHT_COLOR_SWATCH[hl.color] || HIGHLIGHT_COLOR_SWATCH.yellow,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate(hl.unitIndex, hl.selectedText)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-80 max-w-[170px] truncate"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{hl.unitLabel || unitFallback}</span>
        </button>

        <div className="flex items-center gap-1">
          {(Object.keys(HIGHLIGHT_COLOR_SWATCH) as HighlightColor[]).map(
            (c) => {
              const active = hl.color === c;
              const label = t(COLOR_LABEL_KEY[c]);
              return (
                <button
                  key={c}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  onClick={() => onChangeColor(c)}
                  className="h-3.5 w-3.5 rounded-full cursor-pointer transition-transform hover:scale-110"
                  style={{
                    backgroundColor: HIGHLIGHT_COLOR_SWATCH[c],
                    opacity: active ? 1 : 0.65,
                    transform: active ? "scale(1.15)" : undefined,
                    outline: active ? "2px solid var(--text-primary)" : "none",
                    outlineOffset: "1px",
                  }}
                />
              );
            }
          )}
          <button
            type="button"
            onClick={onConvertToNote}
            className="ml-1 p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={t("convertToNote")}
            aria-label={t("convertToNote")}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCreateFlashcard}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={t("actionFlashcard")}
            aria-label={t("actionFlashcard")}
          >
            <Layers className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onStartEdit}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={t("actionNote")}
            aria-label={t("actionNote")}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 cursor-pointer hover:opacity-80"
            style={{ color: "var(--danger)" }}
            title={t("delete")}
            aria-label={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <blockquote
        onClick={() => onNavigate(hl.unitIndex, hl.selectedText)}
        className="text-xs leading-relaxed cursor-pointer line-clamp-5"
        style={{ color: "var(--text-primary)" }}
      >
        “{hl.selectedText}”
      </blockquote>

      {isEditing ? (
        <div className="space-y-2 pt-1">
          <textarea
            autoFocus
            rows={3}
            value={draftNote}
            onChange={(e) => onDraftNoteChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                onSaveNote();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancelEdit();
              }
            }}
            placeholder={t("notePlaceholder")}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              {t("highlightNoteHint")}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onCancelEdit}
                className="rounded-md border px-2.5 py-1 text-xs cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={onSaveNote}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                <Check className="h-3 w-3" />
                <span>{t("save")}</span>
              </button>
            </div>
          </div>
        </div>
      ) : hl.note ? (
        <div
          className="rounded-lg px-2.5 py-2"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-secondary)",
          }}
        >
          <NoteMarkdown
            content={hl.note}
            onNavigate={(u) => onNavigate(u)}
            enableObsidian
            compact
          />
        </div>
      ) : null}
    </div>
  );
}
