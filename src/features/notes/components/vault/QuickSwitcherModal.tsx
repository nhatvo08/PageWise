"use client";

import { useImperativeHandle, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  FileText,
  BookOpen,
  LayoutDashboard,
  CalendarDays,
  Share2,
  Plus,
  Archive,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteCanvasItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

interface QuickSwitcherModalProps {
  notes: NoteItem[];
  canvases: NoteCanvasItem[];
  documents: VaultDocSummary[];
  onClose: () => void;
  onOpenNote: (note: NoteItem) => void;
  onCreateNoteWithTitle: (title: string) => void;
  onOpenCanvas: (canvas: NoteCanvasItem) => void;
  onOpenDocument: (docId: string) => void;
  onOpenDailyNote: () => void;
  onOpenGraph: () => void;
  onCreateCanvas: () => void;
  onOpenImportExport: () => void;
}

interface SwitcherItem {
  id: string;
  label: string;
  detail: string;
  icon: typeof FileText;
  run: () => void;
}

function foldVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

interface BuildSwitcherItemsArgs {
  query: string;
  notes: NoteItem[];
  canvases: NoteCanvasItem[];
  documents: VaultDocSummary[];
  t: ReturnType<typeof useApp>["t"];
  locale: "vi" | "en";
  onOpenNote: (note: NoteItem) => void;
  onCreateNoteWithTitle: (title: string) => void;
  onOpenCanvas: (canvas: NoteCanvasItem) => void;
  onOpenDocument: (docId: string) => void;
  onOpenDailyNote: () => void;
  onOpenGraph: () => void;
  onCreateCanvas: () => void;
  onOpenImportExport: () => void;
}

function buildSwitcherItems({
  query,
  notes,
  canvases,
  documents,
  t,
  locale,
  onOpenNote,
  onCreateNoteWithTitle,
  onOpenCanvas,
  onOpenDocument,
  onOpenDailyNote,
  onOpenGraph,
  onCreateCanvas,
  onOpenImportExport,
}: BuildSwitcherItemsArgs): { items: SwitcherItem[]; hiddenCount: number } {
  const qRaw = query.trim();
  const qFolded = foldVietnamese(qRaw);
  const qTokens = qFolded.split(/\s+/).filter(Boolean);
  const matchesQuery = (haystack: string) => {
    if (qTokens.length === 0) return true;
    const folded = foldVietnamese(haystack);
    return qTokens.every((tok) => folded.includes(tok));
  };

  const list: SwitcherItem[] = [];
  let hidden = 0;
  const limit = 20;

  const commands: SwitcherItem[] = [
    {
      id: "cmd-daily",
      label: t("vaultDailyNote"),
      detail: "Command",
      icon: CalendarDays,
      run: onOpenDailyNote,
    },
    {
      id: "cmd-graph",
      label: t("vaultGraph"),
      detail: "Command",
      icon: Share2,
      run: onOpenGraph,
    },
    {
      id: "cmd-canvas",
      label: t("vaultNewCanvas"),
      detail: "Command",
      icon: LayoutDashboard,
      run: onCreateCanvas,
    },
    {
      id: "cmd-io",
      label: t("vaultImportExport"),
      detail: "Command",
      icon: Archive,
      run: onOpenImportExport,
    },
  ];

  for (const n of notes) {
    const title = n.title.trim() || "Untitled";
    if (!qRaw && list.length >= limit) {
      hidden++;
      continue;
    }
    const hay = `${title} ${n.aliases.join(" ")} ${n.tags.join(" ")}`;
    if (!matchesQuery(hay)) continue;
    if (list.length >= limit) {
      hidden++;
      continue;
    }
    list.push({
      id: `note-${n.id}`,
      label: title,
      detail: n.documentTitle ? `📖 ${n.documentTitle}` : t("editorDetailNote"),
      icon: FileText,
      run: () => onOpenNote(n),
    });
  }

  for (const c of canvases) {
    if (!matchesQuery(c.title)) continue;
    if (list.length >= limit) {
      hidden++;
      continue;
    }
    list.push({
      id: `canvas-${c.id}`,
      label: `${c.title}.canvas`,
      detail: "Canvas",
      icon: LayoutDashboard,
      run: () => onOpenCanvas(c),
    });
  }

  for (const d of documents) {
    if (!matchesQuery(d.title)) continue;
    if (list.length >= limit) {
      hidden++;
      continue;
    }
    list.push({
      id: `doc-${d.id}`,
      label: d.title,
      detail: locale === "vi" ? "Tài liệu PageWise" : "PageWise Document",
      icon: BookOpen,
      run: () => onOpenDocument(d.id),
    });
  }

  for (const cmd of commands) {
    if (matchesQuery(cmd.label)) {
      if (list.length < limit) list.push(cmd);
      else hidden++;
    }
  }

  // Append "Create new note" at the END so pressing Enter opens the best existing match first!
  // (Only becomes index 0 automatically when zero items match.)
  if (qRaw && !notes.some((n) => foldVietnamese(n.title.trim()) === qFolded)) {
    list.push({
      id: "cmd-create-new",
      label: `${locale === "vi" ? "Tạo ghi chú mới" : "Create note"}: "${qRaw}"`,
      detail: locale === "vi" ? "Tạo mới" : "Create",
      icon: Plus,
      run: () => onCreateNoteWithTitle(qRaw),
    });
  }

  return { items: list, hiddenCount: hidden };
}

type SwitcherProps = Omit<QuickSwitcherModalProps, "onClose"> & {
  switcherRef: React.Ref<React.Dispatch<React.SetStateAction<boolean>>>;
};

export function QuickSwitcherModal({ switcherRef, ...props }: SwitcherProps) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(switcherRef, () => setOpen, []);
  return open ? <QuickSwitcher {...props} onClose={() => setOpen(false)} /> : null;
}

function QuickSwitcher({
  notes,
  canvases,
  documents,
  onClose,
  onOpenNote,
  onCreateNoteWithTitle,
  onOpenCanvas,
  onOpenDocument,
  onOpenDailyNote,
  onOpenGraph,
  onCreateCanvas,
  onOpenImportExport,
}: QuickSwitcherModalProps) {
  const { t, locale } = useApp();
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    itemRefs.current[selectedIdx]?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  const { items, hiddenCount } = useMemo(
    () =>
      buildSwitcherItems({
        query,
        notes,
        canvases,
        documents,
        t,
        locale,
        onOpenNote,
        onCreateNoteWithTitle,
        onOpenCanvas,
        onOpenDocument,
        onOpenDailyNote,
        onOpenGraph,
        onCreateCanvas,
        onOpenImportExport,
      }),
    [
      query,
      notes,
      canvases,
      documents,
      t,
      locale,
      onOpenNote,
      onCreateNoteWithTitle,
      onOpenCanvas,
      onOpenDocument,
      onOpenDailyNote,
      onOpenGraph,
      onCreateCanvas,
      onOpenImportExport,
    ]
  );

  const runSelected = (item?: SwitcherItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center gap-2 border-b px-3.5 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Search
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) =>
                  items.length === 0 ? 0 : Math.min(items.length - 1, i + 1)
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                const safeIdx = Math.max(
                  0,
                  Math.min(items.length - 1, selectedIdx)
                );
                runSelected(items[safeIdx]);
              }
            }}
            placeholder={
              locale === "vi"
                ? "Tìm ghi chú, tài liệu, canvas hoặc gõ tên mới để tạo..."
                : "Jump to note, document, canvas, or type a new title..."
            }
            className="w-full bg-transparent text-sm outline-none"
          />
          <kbd
            className="rounded border px-1.5 py-0.5 text-[10px]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => runSelected(item)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate font-medium">{item.label}</span>
                <span
                  className="text-[10px] shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.detail}
                </span>
              </button>
            );
          })}
          {hiddenCount > 0 && (
            <div
              className="px-3 py-1.5 text-center text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi"
                ? `+${hiddenCount} kết quả khác — gõ thêm để lọc chính xác hơn`
                : `+${hiddenCount} more matches — type more to narrow down`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
