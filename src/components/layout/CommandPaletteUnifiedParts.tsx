"use client";

import { BookOpen, Brain, Highlighter, Layers, StickyNote } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { HighlightSemanticRole } from "@/contracts";
import type { PaletteEntry } from "./CommandPaletteParts";

export type UnifiedFilterTab =
  | "all"
  | "chunk"
  | "highlight"
  | "note"
  | "flashcard"
  | "concept";

export interface UnifiedHitPayload {
  id: string;
  entityType: "chunk" | "highlight" | "note" | "flashcard" | "concept";
  documentId: string | null;
  documentTitle: string;
  title: string;
  snippet: string;
  unitIndex: number | null;
  unitLabel: string;
  meta?: {
    color?: string;
    highlightRole?: HighlightSemanticRole;
    cardType?: string;
    masteryTier?: string;
    noteId?: string;
  };
}

type TranslateFn = ReturnType<typeof useApp>["t"];

export function buildUnifiedPaletteEntries(params: {
  unifiedHits: UnifiedHitPayload[];
  t: TranslateFn;
  onClose: () => void;
  documentId?: string;
  onJumpToUnit?: (unitIndex: number, snippet?: string) => void;
  pushRoute: (href: string) => void;
}): PaletteEntry[] {
  const { unifiedHits, t, onClose, documentId, onJumpToUnit, pushRoute } = params;

  const iconByType = {
    chunk: BookOpen,
    highlight: Highlighter,
    note: StickyNote,
    flashcard: Layers,
    concept: Brain,
  } as const;

  const groupByType = {
    chunk: t("unifiedGroupChunks"),
    highlight: t("unifiedGroupHighlights"),
    note: t("unifiedGroupNotes"),
    flashcard: t("unifiedGroupFlashcards"),
    concept: t("unifiedGroupConcepts"),
  } as const;

  return unifiedHits.map((hit) => {
    const selectHit = () => {
      onClose();
      if (
        hit.documentId &&
        documentId &&
        hit.documentId === documentId &&
        hit.unitIndex &&
        onJumpToUnit &&
        (hit.entityType === "chunk" || hit.entityType === "highlight")
      ) {
        onJumpToUnit(hit.unitIndex, hit.snippet);
        return;
      }
      if (hit.entityType === "note" && hit.meta?.noteId) {
        pushRoute(`/notes?noteId=${encodeURIComponent(hit.meta.noteId)}`);
        return;
      }
      if (hit.entityType === "concept") {
        pushRoute(
          hit.documentId
            ? `/reader/${hit.documentId}?tab=coach${hit.unitIndex ? `&unit=${hit.unitIndex}` : ""}`
            : "/mastery"
        );
        return;
      }
      if (hit.entityType === "flashcard" && hit.documentId) {
        pushRoute(
          `/reader/${hit.documentId}?tab=flashcards${hit.unitIndex ? `&unit=${hit.unitIndex}` : ""}`
        );
        return;
      }
      if (hit.documentId) {
        pushRoute(
          `/reader/${hit.documentId}${hit.unitIndex ? `?unit=${hit.unitIndex}` : ""}`
        );
      }
    };

    const subtitle = [hit.documentTitle, hit.unitLabel, hit.snippet]
      .filter(Boolean)
      .join(" · ");

    return {
      id: `unified-${hit.id}`,
      group: groupByType[hit.entityType],
      label: hit.title,
      subtitle,
      badge:
        hit.meta?.highlightRole ||
        hit.meta?.masteryTier ||
        hit.unitLabel ||
        undefined,
      keywords: "",
      icon: iconByType[hit.entityType],
      onSelect: selectHit,
    };
  });
}

interface CommandPaletteFilterBarProps {
  t: TranslateFn;
  entityFilter: UnifiedFilterTab;
  roleFilter: HighlightSemanticRole | "";
  documentId?: string;
  scopeCurrentDocOnly: boolean;
  onSelectEntityFilter: (id: UnifiedFilterTab) => void;
  onChangeRoleFilter: (role: HighlightSemanticRole | "") => void;
  onToggleScopeCurrentDoc: () => void;
}

export function CommandPaletteFilterBar({
  t,
  entityFilter,
  roleFilter,
  documentId,
  scopeCurrentDocOnly,
  onSelectEntityFilter,
  onChangeRoleFilter,
  onToggleScopeCurrentDoc,
}: CommandPaletteFilterBarProps) {
  const filterChips: Array<{ id: UnifiedFilterTab; label: string }> = [
    { id: "all", label: t("unifiedFilterAll") },
    { id: "chunk", label: t("unifiedGroupChunks") },
    { id: "highlight", label: t("unifiedGroupHighlights") },
    { id: "note", label: t("unifiedGroupNotes") },
    { id: "flashcard", label: t("unifiedGroupFlashcards") },
    { id: "concept", label: t("unifiedGroupConcepts") },
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 border-b px-3.5 py-2 text-[11px]"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-secondary)",
      }}
    >
      {filterChips.map((chip) => {
        const active = entityFilter === chip.id && !roleFilter;
        return (
          <button
            key={chip.id}
            type="button"
            onClick={() => onSelectEntityFilter(chip.id)}
            className="rounded-full px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: active ? "var(--accent-soft)" : "var(--bg-elevated)",
              color: active ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {chip.label}
          </button>
        );
      })}

      <select
        value={roleFilter}
        onChange={(e) => onChangeRoleFilter(e.target.value as HighlightSemanticRole | "")}
        className="ml-auto rounded-md border px-1.5 py-0.5 text-[10.5px] outline-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        aria-label={t("unifiedHighlightRoleFilter")}
      >
        <option value="">{t("unifiedHighlightRoleFilter")}</option>
        <option value="confusion">{t("hlRoleConfusion")}</option>
        <option value="exam_focus">{t("hlRoleExamFocus")}</option>
        <option value="definition">{t("hlRoleDefinition")}</option>
        <option value="key_point">{t("hlRoleKeyPoint")}</option>
        <option value="example">{t("hlRoleExample")}</option>
      </select>

      {documentId && (
        <button
          type="button"
          onClick={onToggleScopeCurrentDoc}
          className="rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
          style={{
            backgroundColor: scopeCurrentDocOnly
              ? "var(--accent-soft)"
              : "var(--bg-elevated)",
            borderColor: scopeCurrentDocOnly
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: scopeCurrentDocOnly ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          {scopeCurrentDocOnly ? t("unifiedScopeThisDoc") : t("unifiedScopeAllDocs")}
        </button>
      )}
    </div>
  );
}
