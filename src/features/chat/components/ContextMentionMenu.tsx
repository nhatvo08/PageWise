"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { BookOpen, FileText, Highlighter, StickyNote } from "lucide-react";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { PopoverInteractionSource } from "../hooks/usePopoverKeyboardNav";
import type { PinnedContextItem } from "../types";

export function filterMentionItems(params: {
  query: string;
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  pinnedIds: Set<string>;
  locale: "vi" | "en";
}): PinnedContextItem[] {
  const { query, units, toc, notes, highlights, pinnedIds, locale } = params;
  const q = query.trim().toLowerCase();
  const out: PinnedContextItem[] = [];

  let tocCount = 0;
  for (const t of toc) {
    const id = `toc:${t.unitIndex}:${t.title.slice(0, 24)}`;
    if (pinnedIds.has(id)) continue;
    const label = `${t.title} (${t.unitIndex})`;
    if (!q || label.toLowerCase().includes(q) || String(t.unitIndex) === q) {
      out.push({ id, kind: "toc", label, unitIndex: t.unitIndex });
      tocCount++;
    }
    if (tocCount >= 4) break;
  }

  let unitCount = 0;
  for (const u of units) {
    const id = `unit:${u.unitIndex}`;
    if (pinnedIds.has(id)) continue;
    if (
      !q ||
      u.displayLabel.toLowerCase().includes(q) ||
      String(u.unitIndex).includes(q)
    ) {
      out.push({ id, kind: "unit", label: u.displayLabel, unitIndex: u.unitIndex });
      unitCount++;
    }
    if (unitCount >= 5) break;
  }

  let noteCount = 0;
  for (const n of notes) {
    const id = `note:${n.id}`;
    if (pinnedIds.has(id)) continue;
    const title = n.title || (locale === "vi" ? "Ghi chú" : "Note");
    if (
      !q ||
      title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q)
    ) {
      out.push({
        id,
        kind: "note",
        label: title,
        unitIndex: n.unitIndex ?? undefined,
        refId: n.id,
      });
      noteCount++;
    }
    if (noteCount >= 4) break;
  }

  let hlCount = 0;
  for (const h of highlights) {
    const id = `hl:${h.id}`;
    if (pinnedIds.has(id)) continue;
    const preview = h.selectedText.slice(0, 56);
    if (
      !q ||
      preview.toLowerCase().includes(q) ||
      h.note.toLowerCase().includes(q)
    ) {
      out.push({
        id,
        kind: "highlight",
        label: `${h.unitLabel}: ${preview}`,
        unitIndex: h.unitIndex,
        refId: h.id,
      });
      hlCount++;
    }
    if (hlCount >= 4) break;
  }

  return out.slice(0, 10);
}

interface ContextMentionMenuProps {
  query: string;
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  pinnedIds: Set<string>;
  locale: "vi" | "en";
  activeIndex?: number;
  interactionSource?: PopoverInteractionSource;
  listboxId?: string;
  onSelect: (item: PinnedContextItem) => void;
  onItemPointerMove?: (index: number) => void;
  onClose: () => void;
}

export const ContextMentionMenu = React.memo(function ContextMentionMenu({
  query,
  units,
  toc,
  notes,
  highlights,
  pinnedIds,
  locale,
  activeIndex = 0,
  interactionSource = "keyboard",
  listboxId = "pw-reader-mention-menu",
  onSelect,
  onItemPointerMove,
  onClose,
}: ContextMentionMenuProps) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const items = useMemo(
    () =>
      filterMentionItems({
        query,
        units,
        toc,
        notes,
        highlights,
        pinnedIds,
        locale,
      }),
    [highlights, locale, notes, pinnedIds, query, toc, units]
  );

  const clampedIndex =
    items.length > 0 ? Math.max(0, Math.min(activeIndex, items.length - 1)) : 0;

  useEffect(() => {
    if (interactionSource !== "keyboard" || items.length === 0) return;
    const el = optionRefs.current[clampedIndex];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [clampedIndex, interactionSource, items.length]);

  if (items.length === 0) return null;

  const iconFor = (kind: PinnedContextItem["kind"]) => {
    switch (kind) {
      case "toc":
        return <BookOpen className="h-3 w-3 shrink-0" />;
      case "note":
        return <StickyNote className="h-3 w-3 shrink-0" />;
      case "highlight":
        return <Highlighter className="h-3 w-3 shrink-0" />;
      default:
        return <FileText className="h-3 w-3 shrink-0" />;
    }
  };

  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-xl border shadow-xl overflow-hidden text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-2.5 py-1.5 text-[10.5px] font-semibold"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span>
          {locale === "vi"
            ? "Ghim ngữ cảnh tài liệu (@mention · ↑↓ chọn · Enter gắn)"
            : "Pin document context (@mention · ↑↓ navigate · Enter pin)"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer opacity-70 hover:opacity-100"
        >
          Esc
        </button>
      </div>
      <div
        id={listboxId}
        role="listbox"
        aria-label={locale === "vi" ? "Ghim ngữ cảnh tài liệu" : "Pin document context"}
        aria-activedescendant={`${listboxId}-opt-${clampedIndex}`}
        className="max-h-48 overflow-y-auto pw-chat-scroll-subtle divide-y"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {items.map((item, idx) => {
          const isActive = idx === clampedIndex;
          return (
            <button
              key={item.id}
              ref={(el) => {
                optionRefs.current[idx] = el;
              }}
              id={`${listboxId}-opt-${idx}`}
              role="option"
              aria-selected={isActive}
              type="button"
              onMouseMove={() => onItemPointerMove?.(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
              className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left cursor-pointer transition-colors"
              style={{
                color: "var(--text-primary)",
                backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
              }}
            >
              <span style={{ color: "var(--accent)" }}>{iconFor(item.kind)}</span>
              <span className="flex-1 truncate">{item.label}</span>
              <span
                className="text-[10px] uppercase shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {item.kind}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
