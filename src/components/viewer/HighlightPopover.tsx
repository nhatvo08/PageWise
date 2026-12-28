"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { useStudyFocusMode } from "@/features/workspace";
import {
  getHighlightRoleLabel,
  parseHighlightSemantics,
  type HighlightSemanticMap,
} from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { HIGHLIGHT_COLOR_SWATCHES, type HighlightColor, type HighlightItem } from "./types";

const COLORS = HIGHLIGHT_COLOR_SWATCHES;

export interface HighlightAnchorRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface HighlightPopoverProps {
  highlight: HighlightItem | null;
  anchorRect: HighlightAnchorRect | null;
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: { color?: HighlightColor; note?: string }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenInStudio: (item: HighlightItem) => void;
  onAskAi: (item: HighlightItem) => void;
  onCreateFlashcard: (item: HighlightItem) => void;
  onInstantCloze?: (item: HighlightItem) => void;
  onInstantConcept?: (item: HighlightItem) => void;
}

function computePopoverPosition(anchorRect: HighlightAnchorRect) {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardWidth = Math.min(340, vw - 24);
  const left = Math.max(
    12,
    Math.min(anchorRect.left + anchorRect.width / 2 - cardWidth / 2, vw - cardWidth - 12)
  );
  const preferBelow = anchorRect.top + anchorRect.height + 10;
  const top =
    preferBelow + 260 > vh
      ? Math.max(56, anchorRect.top - 260)
      : Math.max(56, preferBelow);
  return { top, left, cardWidth };
}

function HighlightPopoverHeader({
  highlight,
  locale,
  semantics,
  t,
  onColorClick,
  onClose,
}: {
  highlight: HighlightItem;
  locale: "vi" | "en";
  semantics: HighlightSemanticMap;
  t: (key: TranslationKey) => string;
  onColorClick: (color: HighlightColor) => void;
  onClose: () => void;
}) {
  const currentRoleLabel = getHighlightRoleLabel(highlight.color, locale, semantics);
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3 py-2"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5">
        {COLORS.map((c) => {
          const active = highlight.color === c.key;
          const roleLabel = getHighlightRoleLabel(c.key, locale, semantics);
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onColorClick(c.key)}
              className="h-5 w-5 rounded-full border transition-transform hover:scale-110 cursor-pointer flex items-center justify-center"
              style={{
                backgroundColor: c.swatch,
                borderColor: active ? "var(--text-primary)" : "rgba(0,0,0,0.18)",
                boxShadow: active ? "0 0 0 2px var(--bg-elevated)" : undefined,
              }}
              title={`${t("hlChangeColor")}: ${roleLabel}`}
            >
              {active && <Check className="h-3 w-3 text-black/80" />}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className="text-[10px] font-medium truncate max-w-[120px]"
          style={{ color: "var(--text-muted)" }}
          title={`${currentRoleLabel} · ${highlight.unitLabel}`}
        >
          {currentRoleLabel}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-0.5 cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function HighlightPopoverFooter({
  highlight,
  confirmDelete,
  deleting,
  isAiOffMode,
  t,
  onCreateFlashcard,
  onInstantCloze,
  onInstantConcept,
  onAskAi,
  onOpenInStudio,
  onDeleteClick,
  onClose,
}: {
  highlight: HighlightItem;
  confirmDelete: boolean;
  deleting: boolean;
  isAiOffMode: boolean;
  t: (key: TranslationKey) => string;
  onCreateFlashcard: (item: HighlightItem) => void;
  onInstantCloze?: (item: HighlightItem) => void;
  onInstantConcept?: (item: HighlightItem) => void;
  onAskAi: (item: HighlightItem) => void;
  onOpenInStudio: (item: HighlightItem) => void;
  onDeleteClick: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-1 border-t px-2.5 py-1.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-1">
        {onInstantCloze ? (
          <button
            type="button"
            onClick={() => {
              onInstantCloze(highlight);
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: "#059669" }}
            title={t("captureInstantClozeHint")}
          >
            <Zap className="h-3 w-3" />
            <span>{t("captureInstantCloze")}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onCreateFlashcard(highlight);
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
            title={t("actionFlashcard")}
          >
            <Layers className="h-3 w-3" />
            <span>{t("actionFlashcard")}</span>
          </button>
        )}

        {onInstantConcept && (
          <button
            type="button"
            onClick={() => {
              onInstantConcept(highlight);
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
            title={t("captureSaveConceptHint")}
          >
            <BookmarkPlus className="h-3 w-3" />
            <span>{t("captureSaveConcept")}</span>
          </button>
        )}

        {!isAiOffMode && (
          <button
            type="button"
            onClick={() => {
              onAskAi(highlight);
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-secondary)" }}
            title={t("actionAskAi")}
          >
            <MessageSquare className="h-3 w-3" />
            <span>{t("actionAskAi")}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenInStudio(highlight);
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-md p-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--text-secondary)" }}
          title={t("hlOpenInNotes")}
        >
          <ExternalLink className="h-3 w-3" />
        </button>
      </div>

      <button
        type="button"
        disabled={deleting}
        onClick={onDeleteClick}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors"
        style={{
          backgroundColor: confirmDelete ? "var(--danger-soft)" : "transparent",
          color: "var(--danger)",
        }}
        title={t("hlDelete")}
      >
        {deleting ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Trash2 className="h-3 w-3" />
        )}
        {confirmDelete && <span>{t("hlDeleteConfirm")}</span>}
      </button>
    </div>
  );
}

export function HighlightPopover({
  highlight,
  anchorRect,
  onClose,
  onUpdate,
  onDelete,
  onOpenInStudio,
  onAskAi,
  onCreateFlashcard,
  onInstantCloze,
  onInstantConcept,
}: HighlightPopoverProps) {
  const { t, locale } = useApp();
  const prefs = usePreferences();
  const semantics = useMemo(
    () => parseHighlightSemantics(prefs.highlightSemanticsJson),
    [prefs.highlightSemanticsJson]
  );
  const { isAiOffMode } = useStudyFocusMode();
  const [noteDraft, setNoteDraft] = useState(highlight?.note || "");
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setNoteDraft(highlight?.note || "");
    setSavedFlag(false);
    setConfirmDelete(false);
  }, [highlight?.id, highlight?.note]);

  useEffect(() => {
    if (!highlight) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-highlight-popover="true"]')) return;
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [highlight, onClose]);

  if (!highlight || !anchorRect) return null;

  const { top, left, cardWidth } = computePopoverPosition(anchorRect);
  const noteDirty = noteDraft !== highlight.note;

  const handleSaveNote = async () => {
    if (!noteDirty || saving) return;
    setSaving(true);
    try {
      await onUpdate(highlight.id, { note: noteDraft });
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1600);
    } finally {
      setSaving(false);
    }
  };

  const handleColorClick = async (color: HighlightColor) => {
    if (color === highlight.color) return;
    await onUpdate(highlight.id, { color });
  };

  const handleDeleteClick = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDelete(highlight.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      data-highlight-popover="true"
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-50 rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        width: `${cardWidth}px`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <HighlightPopoverHeader
        highlight={highlight}
        locale={locale}
        semantics={semantics}
        t={t}
        onColorClick={(c) => void handleColorClick(c)}
        onClose={onClose}
      />

      <div className="p-3 space-y-2.5">
        <p
          className="text-[11px] italic line-clamp-2 border-l-2 pl-2"
          style={{
            color: "var(--text-secondary)",
            borderColor: "var(--accent)",
          }}
        >
          “{highlight.selectedText}”
        </p>

        <div className="space-y-1.5">
          <textarea
            ref={textareaRef}
            rows={3}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSaveNote();
              }
            }}
            placeholder={t("hlNotePlaceholder")}
            className="w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />

          <div className="flex items-center justify-between">
            <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              Ctrl+Enter
            </span>
            <button
              type="button"
              disabled={!noteDirty || saving}
              onClick={() => void handleSaveNote()}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45 transition-opacity"
              style={{
                backgroundColor: savedFlag ? "var(--accent-soft)" : "var(--accent)",
                color: savedFlag ? "var(--accent)" : "var(--accent-foreground)",
              }}
            >
              {saving ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : savedFlag ? (
                <Check className="h-3 w-3" />
              ) : null}
              <span>{savedFlag ? t("saved") : t("hlSaveNote")}</span>
            </button>
          </div>
        </div>
      </div>

      <HighlightPopoverFooter
        highlight={highlight}
        confirmDelete={confirmDelete}
        deleting={deleting}
        isAiOffMode={isAiOffMode}
        t={t}
        onCreateFlashcard={onCreateFlashcard}
        onInstantCloze={onInstantCloze}
        onInstantConcept={onInstantConcept}
        onAskAi={onAskAi}
        onOpenInStudio={onOpenInStudio}
        onDeleteClick={() => void handleDeleteClick()}
        onClose={onClose}
      />
    </div>
  );
}
