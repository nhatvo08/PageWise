"use client";

import { useMemo, useState, useCallback } from "react";
import {
  ChevronRight, ChevronDown, StickyNote, Highlighter, ClipboardCheck, Bookmark,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { TocItem, TocSource } from "@/lib/adapters/types";
import { redetectDocumentTocApi, updateDocumentTocApi } from "../api";
import { TocContent } from "./TocContent";

export interface TocTreeNode {
  item: TocItem;
  children: TocTreeNode[];
}

function buildTocTree(items: TocItem[]): TocTreeNode[] {
  const roots: TocTreeNode[] = [];
  const stack: TocTreeNode[] = [];

  for (const item of items) {
    const node: TocTreeNode = { item, children: [] };
    const lvl = Math.min(4, Math.max(1, item.level || 1));

    while (
      stack.length > 0 &&
      Math.min(4, Math.max(1, stack[stack.length - 1].item.level || 1)) >= lvl
    ) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  return roots;
}

function collectParentIds(nodes: TocTreeNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.children.length > 0) {
      out.push(n.item.id);
      collectParentIds(n.children, out);
    }
  }
  return out;
}

function detectPrimarySource(items: TocItem[]): TocSource | null {
  if (items.length === 0) return null;
  const counts = new Map<TocSource, number>();
  for (const item of items) {
    if (!item.source) continue;
    counts.set(item.source, (counts.get(item.source) || 0) + 1);
  }
  if (counts.size === 0) return null;
  if (counts.has("manual")) return "manual";
  if (counts.has("ai")) return "ai";
  let best: TocSource = "structure";
  let bestCount = -1;
  for (const [src, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      best = src;
      bestCount = cnt;
    }
  }
  return best;
}

interface TocSidebarProps {
  embedded?: boolean;
  documentId: string;
  totalUnits: number;
  toc: TocItem[];
  units: UnitOption[];
  currentUnit: number;
  noteCounts?: Map<number, number>;
  highlightCounts: Map<number, number>;
  bookmarkedUnits?: Set<number>;
  unitMasteryMap?: Map<
    number,
    { status: "weak" | "developing" | "strong" | "untested"; masteryScore: number | null }
  >;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onTocChange?: (nextToc: TocItem[]) => void;
  onQuizUnit?: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onClose: () => void;
}

export function TocSidebar({
  embedded = false,
  documentId,
  totalUnits,
  toc,
  units,
  currentUnit,
  noteCounts,
  highlightCounts,
  bookmarkedUnits,
  unitMasteryMap,
  onNavigate,
  onTocChange,
  onQuizUnit,
  onQuickNoteForUnit,
  onClose,
}: TocSidebarProps) {
  const { t, locale } = useApp();
  const [tocFilter, setTocFilter] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [busyMode, setBusyMode] = useState<"algorithm" | "ai" | "save" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TocItem[]>([]);

  const sourceItems = useMemo<TocItem[]>(() => {
    if (toc.length > 0) return toc;
    return units.map((u) => ({
      id: `u-${u.unitIndex}`,
      title: u.heading || u.shortLabel,
      unitIndex: u.unitIndex,
      level: u.level,
      source: "heuristic" as TocSource,
    }));
  }, [toc, units]);

  const primarySource = useMemo(
    () => detectPrimarySource(sourceItems),
    [sourceItems]
  );

  const sourceBadgeLabel = useMemo(() => {
    switch (primarySource) {
      case "native":
        return t("tocSourceNative");
      case "structure":
        return t("tocSourceStructure");
      case "heuristic":
        return t("tocSourceHeuristic");
      case "ai":
        return t("tocSourceAi");
      case "manual":
        return t("tocSourceManual");
      default:
        return null;
    }
  }, [primarySource, t]);

  const tree = useMemo(() => buildTocTree(sourceItems), [sourceItems]);
  const allParentIds = useMemo(() => collectParentIds(tree), [tree]);

  const filteredItems = useMemo(() => {
    const q = tocFilter.trim().toLowerCase();
    if (!q) return null;
    return sourceItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || String(item.unitIndex) === q
    );
  }, [sourceItems, tocFilter]);

  // Active item ID: exact match on currentUnit, or latest preceding TOC entry
  const activeTocIds = useMemo(() => {
    const exact = sourceItems.filter((i) => i.unitIndex === currentUnit);
    if (exact.length > 0) return new Set(exact.map((i) => i.id));
    let latest: TocItem | null = null;
    for (const item of sourceItems) {
      if (item.unitIndex <= currentUnit) latest = item;
    }
    return latest ? new Set([latest.id]) : new Set<string>();
  }, [sourceItems, currentUnit]);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allCollapsed =
    allParentIds.length > 0 && allParentIds.every((id) => collapsedIds.has(id));

  const toggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedIds(new Set());
    } else {
      setCollapsedIds(new Set(allParentIds));
    }
  };

  const handleRedetect = async (mode: "algorithm" | "ai") => {
    setErrorMsg(null);
    setBusyMode(mode);
    try {
      const res = await redetectDocumentTocApi(documentId, mode, locale);
      onTocChange?.(res.toc);
      setCollapsedIds(new Set());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to detect TOC");
    } finally {
      setBusyMode(null);
    }
  };

  const handleStartEdit = () => {
    setErrorMsg(null);
    setDraft(sourceItems.map((item) => ({ ...item })));
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    setErrorMsg(null);
    const cleaned = draft
      .map((item) => ({ ...item, title: item.title.trim() }))
      .filter((item) => item.title.length > 0);
    setBusyMode("save");
    try {
      const res = await updateDocumentTocApi(documentId, cleaned);
      onTocChange?.(res.toc);
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save TOC");
    } finally {
      setBusyMode(null);
    }
  };

  const renderTreeNode = (node: TocTreeNode, depth: number) => {
    const { item, children } = node;
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedIds.has(item.id);
    const isActive = activeTocIds.has(item.id);
    const nCount = noteCounts?.get(item.unitIndex) || 0;
    const hCount = highlightCounts.get(item.unitIndex) || 0;
    const isBookmarked = bookmarkedUnits?.has(item.unitIndex) ?? false;
    const mastery = unitMasteryMap?.get(item.unitIndex);
    const masteryDotColor =
      mastery?.status === "weak"
        ? "#dc2626"
        : mastery?.status === "developing"
          ? "#d97706"
          : mastery?.status === "strong"
            ? "#16a34a"
            : null;
    const masteryTitle =
      mastery && mastery.masteryScore !== null
        ? `${mastery.status.toUpperCase()} · ${mastery.masteryScore}%`
        : undefined;

    return (
      <div key={item.id}>
        <div
          className="group flex items-center rounded-lg transition-colors hover:bg-[var(--bg-elevated)]"
          style={{
            paddingLeft: `${Math.min(3, depth) * 12 + 4}px`,
            backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleCollapse(item.id)}
              className="p-0.5 shrink-0 cursor-pointer opacity-70 hover:opacity-100"
              style={{ color: "var(--text-muted)" }}
              aria-label="Toggle section"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => onNavigate(item.unitIndex, item.anchor || item.title)}
            className="flex-1 min-w-0 text-left py-1.5 pr-1.5 text-xs flex items-center justify-between gap-1.5 cursor-pointer"
            style={{
              color: isActive ? "var(--accent)" : "var(--text-primary)",
              fontWeight: item.level === 1 ? 600 : item.level === 2 ? 500 : 400,
            }}
            title={masteryTitle ? `${item.title} (${masteryTitle})` : item.title}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {masteryDotColor && (
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: masteryDotColor }}
                  title={masteryTitle}
                />
              )}
              <span className="truncate">{item.title}</span>
            </span>
            <span className="flex items-center gap-1 shrink-0 text-[10px]">
              {isBookmarked && (
                <Bookmark
                  className="h-2.5 w-2.5 shrink-0"
                  fill="currentColor"
                  style={{ color: "var(--accent)" }}
                />
              )}
              {nCount > 0 && (
                <span
                  className="inline-flex items-center gap-0.5"
                  style={{ color: "var(--accent)" }}
                >
                  <StickyNote className="h-2.5 w-2.5" />
                  {nCount}
                </span>
              )}
              {hCount > 0 && (
                <span
                  className="inline-flex items-center gap-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Highlighter className="h-2.5 w-2.5" />
                  {hCount}
                </span>
              )}
              <span
                className="font-mono"
                style={{ color: "var(--text-muted)" }}
              >
                {item.unitIndex}
              </span>
            </span>
          </button>

          {(onQuizUnit || onQuickNoteForUnit) && (
            <div className="hidden group-hover:flex items-center gap-0.5 pr-1 shrink-0">
              {onQuizUnit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuizUnit(item.unitIndex);
                  }}
                  className="rounded p-1 cursor-pointer hover:bg-[var(--accent-soft)]"
                  style={{ color: "var(--accent)" }}
                  title={locale === "vi" ? "Quiz mục này" : "Quiz this unit"}
                >
                  <ClipboardCheck className="h-3 w-3" />
                </button>
              )}
              {onQuickNoteForUnit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickNoteForUnit(item.unitIndex);
                  }}
                  className="rounded p-1 cursor-pointer hover:bg-[var(--accent-soft)]"
                  style={{ color: "var(--text-secondary)" }}
                  title={locale === "vi" ? "Tạo ghi chú mục này" : "Note for this unit"}
                >
                  <StickyNote className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {hasChildren && !isCollapsed && (
          <div className="space-y-0.5">
            {children.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const innerContent = (
    <TocContent {...{
      embedded, t, sourceItems, sourceBadgeLabel, primarySource, onClose, editing, busyMode,
      handleRedetect, handleStartEdit, allParentIds, toggleCollapseAll, allCollapsed,
      errorMsg, setErrorMsg, draft, totalUnits, currentUnit, setDraft, handleSaveEdit,
      setEditing, tocFilter, setTocFilter, filteredItems, activeTocIds, onNavigate, tree,
      renderTreeNode,
    }} />
  );

  if (embedded) {
    return (
      <div className="flex-1 flex flex-col min-h-0 p-2.5 space-y-2">
        {innerContent}
      </div>
    );
  }

  return (
    <aside
      className="w-72 shrink-0 border-r p-3 space-y-2 z-20 flex flex-col min-h-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {innerContent}
    </aside>
  );
}
