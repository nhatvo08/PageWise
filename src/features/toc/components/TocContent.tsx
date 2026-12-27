"use client";

import React from "react";
import {
  X,
  Search,
  RefreshCw,
  Sparkles,
  Pencil,
  Loader2,
  ChevronsDownUp,
  ChevronsUpDown,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TocItem, TocSource } from "@/lib/adapters/types";
import { TocEditorList } from "./TocEditorList";
import type { TocTreeNode } from "./TocSidebar";

type AppTranslator = ReturnType<typeof useApp>["t"];

interface TocContentProps {
  embedded: boolean;
  t: AppTranslator;
  sourceItems: TocItem[];
  sourceBadgeLabel: string | null;
  primarySource: TocSource | null;
  onClose: () => void;
  editing: boolean;
  busyMode: "save" | "ai" | "algorithm" | null;
  handleRedetect: (mode: "algorithm" | "ai") => Promise<void>;
  handleStartEdit: () => void;
  allParentIds: string[];
  toggleCollapseAll: () => void;
  allCollapsed: boolean;
  errorMsg: string | null;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  draft: TocItem[];
  totalUnits: number;
  currentUnit: number;
  setDraft: React.Dispatch<React.SetStateAction<TocItem[]>>;
  handleSaveEdit: () => Promise<void>;
  setEditing: React.Dispatch<React.SetStateAction<boolean>>;
  tocFilter: string;
  setTocFilter: React.Dispatch<React.SetStateAction<string>>;
  filteredItems: TocItem[] | null;
  activeTocIds: Set<string>;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  tree: TocTreeNode[];
  renderTreeNode: (node: TocTreeNode, depth: number) => React.JSX.Element;
}

function TocHeader({
  embedded,
  t,
  itemCount,
  sourceBadgeLabel,
  primarySource,
  onClose,
}: {
  embedded: boolean;
  t: AppTranslator;
  itemCount: number;
  sourceBadgeLabel: string | null;
  primarySource: TocSource | null;
  onClose: () => void;
}) {
  const badge = sourceBadgeLabel ? (
    <span
      className="rounded-full px-1.5 py-0.5 text-[10px] font-medium shrink-0"
      style={{
        backgroundColor:
          primarySource === "ai" ? "var(--accent-soft)" : "var(--bg-elevated)",
        color: primarySource === "ai" ? "var(--accent)" : "var(--text-muted)",
      }}
    >
      {sourceBadgeLabel}
    </span>
  ) : null;

  if (!embedded) {
    return (
      <div
        className="flex items-center justify-between pb-2 border-b shrink-0 gap-1.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold truncate">
            {t("toc")} ({itemCount})
          </span>
          {badge}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 cursor-pointer shrink-0 opacity-75 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (!sourceBadgeLabel) return null;

  return (
    <div className="flex items-center justify-between gap-1.5 shrink-0">
      <span
        className="text-[11px] font-medium"
        style={{ color: "var(--text-muted)" }}
      >
        {itemCount} {t("toc").toLowerCase()}
      </span>
      {badge}
    </div>
  );
}

function TocToolbar({
  t,
  busyMode,
  handleRedetect,
  handleStartEdit,
  allParentIds,
  toggleCollapseAll,
  allCollapsed,
}: {
  t: AppTranslator;
  busyMode: "save" | "ai" | "algorithm" | null;
  handleRedetect: (mode: "algorithm" | "ai") => Promise<void>;
  handleStartEdit: () => void;
  allParentIds: string[];
  toggleCollapseAll: () => void;
  allCollapsed: boolean;
}) {
  return (
    <div className="flex items-center gap-1 shrink-0 flex-wrap">
      <button
        type="button"
        disabled={busyMode !== null}
        onClick={() => handleRedetect("algorithm")}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("tocRedetect")}
      >
        {busyMode === "algorithm" ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <RefreshCw className="h-3 w-3" />
        )}
        <span>{t("tocRedetect")}</span>
      </button>

      <button
        type="button"
        disabled={busyMode !== null}
        onClick={() => handleRedetect("ai")}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--accent)",
        }}
        title={t("tocDetectAi")}
      >
        {busyMode === "ai" ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Sparkles className="h-3 w-3" />
        )}
        <span>{t("tocDetectAi")}</span>
      </button>

      <button
        type="button"
        disabled={busyMode !== null}
        onClick={handleStartEdit}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("tocEdit")}
      >
        <Pencil className="h-3 w-3" />
        <span>{t("tocEdit")}</span>
      </button>

      {allParentIds.length > 0 && (
        <button
          type="button"
          onClick={toggleCollapseAll}
          className="ml-auto rounded-lg border p-1 cursor-pointer opacity-75 hover:opacity-100"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
          title={allCollapsed ? t("tocExpandAll") : t("tocCollapseAll")}
        >
          {allCollapsed ? (
            <ChevronsUpDown className="h-3 w-3" />
          ) : (
            <ChevronsDownUp className="h-3 w-3" />
          )}
        </button>
      )}
    </div>
  );
}

function TocBrowseView({
  t,
  tocFilter,
  setTocFilter,
  filteredItems,
  activeTocIds,
  onNavigate,
  tree,
  renderTreeNode,
}: {
  t: AppTranslator;
  tocFilter: string;
  setTocFilter: React.Dispatch<React.SetStateAction<string>>;
  filteredItems: TocItem[] | null;
  activeTocIds: Set<string>;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  tree: TocTreeNode[];
  renderTreeNode: (node: TocTreeNode, depth: number) => React.JSX.Element;
}) {
  return (
    <>
      <div
        className="flex items-center gap-1.5 rounded-lg border px-2 py-1 shrink-0"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <Search
          className="h-3 w-3 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          type="text"
          value={tocFilter}
          onChange={(e) => setTocFilter(e.target.value)}
          placeholder={t("tocFilterPlaceholder")}
          className="w-full bg-transparent text-xs outline-none"
        />
        {tocFilter && (
          <button
            type="button"
            onClick={() => setTocFilter("")}
            className="cursor-pointer opacity-60 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5 pt-0.5">
        {filteredItems ? (
          filteredItems.length === 0 ? (
            <p
              className="text-xs py-4 text-center"
              style={{ color: "var(--text-muted)" }}
            >
              —
            </p>
          ) : (
            filteredItems.map((item) => {
              const isActive = activeTocIds.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onNavigate(item.unitIndex, item.anchor || item.title)
                  }
                  className="w-full text-left rounded-lg px-2 py-1.5 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-elevated)]"
                  style={{
                    paddingLeft: `${Math.min(3, Math.max(0, item.level - 1)) * 10 + 8}px`,
                    backgroundColor: isActive
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: isActive ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="truncate">{item.title}</span>
                  <span
                    className="font-mono text-[10px] shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {item.unitIndex}
                  </span>
                </button>
              );
            })
          )
        ) : tree.length === 0 ? (
          <p
            className="text-xs py-4 text-center"
            style={{ color: "var(--text-muted)" }}
          >
            {t("tocEmpty")}
          </p>
        ) : (
          tree.map((node) => renderTreeNode(node, 0))
        )}
      </div>
    </>
  );
}

export function TocContent({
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
}: TocContentProps) {
  return (
    <>
      <TocHeader
        embedded={embedded}
        t={t}
        itemCount={sourceItems.length}
        sourceBadgeLabel={sourceBadgeLabel}
        primarySource={primarySource}
        onClose={onClose}
      />

      {!editing && (
        <TocToolbar
          t={t}
          busyMode={busyMode}
          handleRedetect={handleRedetect}
          handleStartEdit={handleStartEdit}
          allParentIds={allParentIds}
          toggleCollapseAll={toggleCollapseAll}
          allCollapsed={allCollapsed}
        />
      )}

      {errorMsg && (
        <div
          className="flex items-start gap-1.5 rounded-lg border p-2 text-[11px] shrink-0"
          style={{
            backgroundColor: "rgba(239, 68, 68, 0.08)",
            borderColor: "rgba(239, 68, 68, 0.3)",
            color: "#ef4444",
          }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {editing ? (
        <TocEditorList
          draft={draft}
          totalUnits={totalUnits}
          currentUnit={currentUnit}
          saving={busyMode === "save"}
          onChangeDraft={setDraft}
          onSave={handleSaveEdit}
          onCancel={() => {
            setEditing(false);
            setErrorMsg(null);
          }}
        />
      ) : (
        <TocBrowseView
          t={t}
          tocFilter={tocFilter}
          setTocFilter={setTocFilter}
          filteredItems={filteredItems}
          activeTocIds={activeTocIds}
          onNavigate={onNavigate}
          tree={tree}
          renderTreeNode={renderTreeNode}
        />
      )}
    </>
  );
}
