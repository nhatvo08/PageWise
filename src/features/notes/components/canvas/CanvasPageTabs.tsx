"use client";

import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Map as MapIcon,
  Maximize,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface CanvasPageTabsProps {
  pages: Array<{
    id: string;
    title: string;
    nodeCount: number;
    edgeCount: number;
  }>;
  activePageId: string;
  zoom: number;
  selectedCount: number;
  totalNodes: number;
  totalEdges: number;
  showMinimap: boolean;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onRenamePage: (pageId: string, title: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onReorderPage?: (fromIdx: number, toIdx: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitView: () => void;
  onToggleMinimap: () => void;
}

export function CanvasPageTabs({
  pages,
  activePageId,
  zoom,
  selectedCount,
  totalNodes,
  totalEdges,
  showMinimap,
  onSelectPage,
  onAddPage,
  onRenamePage,
  onDuplicatePage,
  onDeletePage,
  onReorderPage,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitView,
  onToggleMinimap,
}: CanvasPageTabsProps) {
  const { t, locale } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const renameDoneRef = useRef(false);

  const commitRename = (pageId: string) => {
    if (renameDoneRef.current) return;
    renameDoneRef.current = true;
    const clean = draft.trim();
    if (clean) onRenamePage(pageId, clean);
    setEditingId(null);
  };

  return (
    <footer
      onPointerDown={(e) => e.stopPropagation()}
      className="z-30 flex h-9 shrink-0 items-center justify-between gap-2 border-t px-2.5 select-none"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Page Tabs */}
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {pages.map((p, idx) => {
          const active = p.id === activePageId;
          const isEditing = editingId === p.id;
          return (
            <div
              key={p.id}
              onClick={() => onSelectPage(p.id)}
              onDoubleClick={() => {
                renameDoneRef.current = false;
                setEditingId(p.id);
                setDraft(p.title);
              }}
              title={`${p.title} (${p.nodeCount} nodes · ${p.edgeCount} edges)`}
              className="group flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {isEditing ? (
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => commitRename(p.id)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") commitRename(p.id);
                    if (e.key === "Escape") {
                      renameDoneRef.current = true;
                      setEditingId(null);
                    }
                  }}
                  className="w-24 rounded border bg-transparent px-1 text-[11px] outline-none"
                  style={{ borderColor: "var(--accent)" }}
                />
              ) : (
                <span className="max-w-[110px] truncate">{p.title}</span>
              )}
              {active && !isEditing && (
                <span className="ml-0.5 flex items-center gap-0.5 opacity-75">
                  {onReorderPage && pages.length > 1 && idx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPage(idx, idx - 1);
                      }}
                      title={locale === "vi" ? "Chuyển sang trái" : "Move left"}
                      className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <ChevronLeft className="h-2.5 w-2.5" />
                    </button>
                  )}
                  {onReorderPage && pages.length > 1 && idx < pages.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPage(idx, idx + 1);
                      }}
                      title={locale === "vi" ? "Chuyển sang phải" : "Move right"}
                      className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <ChevronRight className="h-2.5 w-2.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicatePage(p.id);
                    }}
                    title={t("canvasPageDuplicate")}
                    className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Copy className="h-2.5 w-2.5" />
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePage(p.id);
                      }}
                      title={t("canvasPageDelete")}
                      className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </span>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onAddPage}
          title={t("canvasPageAdd")}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Status Bar + Zoom Controls */}
      <div className="flex shrink-0 items-center gap-2 text-[11px]">
        <span
          className="hidden sm:inline tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {selectedCount > 0
            ? locale === "vi"
              ? `Đang chọn ${selectedCount} · `
              : `${selectedCount} selected · `
            : ""}
          {totalNodes} {locale === "vi" ? "node" : "nodes"} · {totalEdges}{" "}
          {locale === "vi" ? "cạnh" : "edges"}
        </span>

        <div className="flex items-center gap-0.5 rounded-lg border px-1 py-0.5" style={{ borderColor: "var(--border-subtle)" }}>
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom Out"
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            title="Reset 100%"
            className="min-w-[40px] rounded px-1 text-center text-[10px] font-semibold tabular-nums hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom In"
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onFitView}
            title="Fit View"
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Maximize className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMinimap}
          title={t("canvasToggleMinimap")}
          className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            backgroundColor: showMinimap ? "var(--accent-soft)" : "transparent",
            color: showMinimap ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <MapIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </footer>
  );
}
