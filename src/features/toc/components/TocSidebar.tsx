"use client";

import { useMemo, useState, useCallback } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { TocItem, TocSource } from "@/lib/adapters/types";
import { redetectDocumentTocApi, updateDocumentTocApi } from "../api";
import { TocContent } from "./TocContent";
import {
  buildTocTree,
  collectParentIds,
  detectPrimarySource,
  resolveSourceBadgeLabel,
  TocTreeNodeRow,
  type TocTreeNode,
  type UnitMasteryMapInput,
} from "./TocSidebarParts";

export type { TocTreeNode };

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
  unitMasteryMap?: UnitMasteryMapInput;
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

  const sourceBadgeLabel = useMemo(
    () => resolveSourceBadgeLabel(primarySource, t),
    [primarySource, t]
  );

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
    setCollapsedIds(allCollapsed ? new Set() : new Set(allParentIds));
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

  const renderTreeNode = (node: TocTreeNode, depth: number) => (
    <TocTreeNodeRow
      key={node.item.id}
      node={node}
      depth={depth}
      collapsedIds={collapsedIds}
      activeTocIds={activeTocIds}
      noteCounts={noteCounts}
      highlightCounts={highlightCounts}
      bookmarkedUnits={bookmarkedUnits}
      unitMasteryMap={unitMasteryMap}
      locale={locale}
      toggleCollapse={toggleCollapse}
      onNavigate={onNavigate}
      onQuizUnit={onQuizUnit}
      onQuickNoteForUnit={onQuickNoteForUnit}
    />
  );

  const innerContent = (
    <TocContent
      {...{
        embedded,
        t,
        sourceItems,
        sourceBadgeLabel,
        primarySource,
        onClose,
        editing,
        busyMode,
        handleRedetect,
        handleStartEdit,
        allParentIds,
        toggleCollapseAll,
        allCollapsed,
        errorMsg,
        setErrorMsg,
        draft,
        totalUnits,
        currentUnit,
        setDraft,
        handleSaveEdit,
        setEditing,
        tocFilter,
        setTocFilter,
        filteredItems,
        activeTocIds,
        onNavigate,
        tree,
        renderTreeNode,
      }}
    />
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
