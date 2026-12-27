"use client";

import React from "react";
import {
  ChevronRight,
  ChevronDown,
  StickyNote,
  Highlighter,
  ClipboardCheck,
  Bookmark,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { TocItem, TocSource } from "@/lib/adapters/types";

export interface TocTreeNode {
  item: TocItem;
  children: TocTreeNode[];
}

export function buildTocTree(items: TocItem[]): TocTreeNode[] {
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

export function collectParentIds(
  nodes: TocTreeNode[],
  out: string[] = []
): string[] {
  for (const n of nodes) {
    if (n.children.length > 0) {
      out.push(n.item.id);
      collectParentIds(n.children, out);
    }
  }
  return out;
}

export function detectPrimarySource(items: TocItem[]): TocSource | null {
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

export function resolveSourceBadgeLabel(
  primarySource: TocSource | null,
  t: ReturnType<typeof useApp>["t"]
): string | null {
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
}

export type UnitMasteryMapInput = Map<
  number,
  {
    status: "weak" | "developing" | "strong" | "untested";
    masteryScore: number | null;
  }
>;

const MASTERY_DOT_COLORS: Record<string, string | undefined> = {
  weak: "#dc2626",
  developing: "#d97706",
  strong: "#16a34a",
};

interface TocTreeNodeRowProps {
  node: TocTreeNode;
  depth: number;
  collapsedIds: Set<string>;
  activeTocIds: Set<string>;
  noteCounts?: Map<number, number>;
  highlightCounts: Map<number, number>;
  bookmarkedUnits?: Set<number>;
  unitMasteryMap?: UnitMasteryMapInput;
  locale: string;
  toggleCollapse: (id: string) => void;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onQuizUnit?: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}

export function TocTreeNodeRow(props: TocTreeNodeRowProps): React.JSX.Element {
  const {
    node,
    depth,
    collapsedIds,
    activeTocIds,
    noteCounts,
    highlightCounts,
    bookmarkedUnits,
    unitMasteryMap,
    locale,
    toggleCollapse,
    onNavigate,
    onQuizUnit,
    onQuickNoteForUnit,
  } = props;
  const { item, children } = node;
  const hasChildren = children.length > 0;
  const isCollapsed = collapsedIds.has(item.id);
  const isActive = activeTocIds.has(item.id);
  const nCount = noteCounts?.get(item.unitIndex) || 0;
  const hCount = highlightCounts.get(item.unitIndex) || 0;
  const isBookmarked = bookmarkedUnits?.has(item.unitIndex) ?? false;
  const mastery = unitMasteryMap?.get(item.unitIndex);
  const masteryDotColor = mastery ? MASTERY_DOT_COLORS[mastery.status] ?? null : null;
  const masteryTitle =
    mastery && mastery.masteryScore !== null
      ? `${mastery.status.toUpperCase()} · ${mastery.masteryScore}%`
      : undefined;

  return (
    <div>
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
            <span className="font-mono" style={{ color: "var(--text-muted)" }}>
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
          {children.map((child) => (
            <TocTreeNodeRow key={child.item.id} {...props} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}
