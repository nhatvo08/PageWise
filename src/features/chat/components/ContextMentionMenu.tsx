"use client";

import React, { useMemo } from "react";
import { BookOpen, FileText, Highlighter, StickyNote } from "lucide-react";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { PinnedContextItem } from "../types";

interface ContextMentionMenuProps {
  query: string;
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  pinnedIds: Set<string>;
  locale: "vi" | "en";
  onSelect: (item: PinnedContextItem) => void;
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
  onSelect,
  onClose,
}: ContextMentionMenuProps) {
  const q = query.trim().toLowerCase();

  const items = useMemo<PinnedContextItem[]>(() => {
    const out: PinnedContextItem[] = [];

    for (const t of toc) {
      const label = `${t.title} (${t.unitIndex})`;
      if (!q || label.toLowerCase().includes(q) || String(t.unitIndex) === q) {
        out.push({
          id: `toc:${t.unitIndex}:${t.title.slice(0, 24)}`,
          kind: "toc",
          label,
          unitIndex: t.unitIndex,
        });
      }
      if (out.length >= 4) break;
    }

    for (const u of units) {
      if (
        !q ||
        u.displayLabel.toLowerCase().includes(q) ||
        String(u.unitIndex).includes(q)
      ) {
        out.push({
          id: `unit:${u.unitIndex}`,
          kind: "unit",
          label: u.displayLabel,
          unitIndex: u.unitIndex,
        });
      }
      if (out.filter((x) => x.kind === "unit").length >= 5) break;
    }

    for (const n of notes) {
      const title = n.title || (locale === "vi" ? "Ghi chú" : "Note");
      if (
        !q ||
        title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      ) {
        out.push({
          id: `note:${n.id}`,
          kind: "note",
          label: title,
          unitIndex: n.unitIndex ?? undefined,
          refId: n.id,
        });
      }
      if (out.filter((x) => x.kind === "note").length >= 4) break;
    }

    for (const h of highlights) {
      const preview = h.selectedText.slice(0, 56);
      if (
        !q ||
        preview.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q)
      ) {
        out.push({
          id: `hl:${h.id}`,
          kind: "highlight",
          label: `${h.unitLabel}: ${preview}`,
          unitIndex: h.unitIndex,
          refId: h.id,
        });
      }
      if (out.filter((x) => x.kind === "highlight").length >= 4) break;
    }

    return out.filter((i) => !pinnedIds.has(i.id)).slice(0, 10);
  }, [highlights, locale, notes, pinnedIds, q, toc, units]);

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
            ? "Ghim ngữ cảnh tài liệu (@mention)"
            : "Pin document context (@mention)"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer opacity-70 hover:opacity-100"
        >
          Esc
        </button>
      </div>
      <div className="max-h-48 overflow-y-auto divide-y" style={{ borderColor: "var(--border-subtle)" }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left cursor-pointer hover:opacity-85 transition-colors"
            style={{ color: "var(--text-primary)" }}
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
        ))}
      </div>
    </div>
  );
});
