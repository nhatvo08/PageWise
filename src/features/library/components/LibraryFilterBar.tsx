"use client";

import React from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export type ReadStatusFilter = "all" | "unread" | "in_progress" | "completed";
export type LibraryViewMode = "grid" | "list";

interface LibraryFilterBarProps {
  search: string;
  typeFilter: string;
  webKindFilter: string;
  statusFilter: ReadStatusFilter;
  folderFilter: string;
  tagFilter: string;
  viewMode: LibraryViewMode;
  folders: string[];
  tags: string[];
  hasWebDocs: boolean;
  onSearchChange: (v: string) => void;
  onTypeFilterChange: (v: string) => void;
  onWebKindFilterChange: (v: string) => void;
  onStatusFilterChange: (v: ReadStatusFilter) => void;
  onFolderFilterChange: (v: string) => void;
  onTagFilterChange: (v: string) => void;
  onViewModeChange: (v: LibraryViewMode) => void;
}

export function LibraryFilterBar({
  search,
  typeFilter,
  webKindFilter,
  statusFilter,
  folderFilter,
  tagFilter,
  viewMode,
  folders,
  tags,
  hasWebDocs,
  onSearchChange,
  onTypeFilterChange,
  onWebKindFilterChange,
  onStatusFilterChange,
  onFolderFilterChange,
  onTagFilterChange,
  onViewModeChange,
}: LibraryFilterBarProps) {
  const { t } = useApp();
  const selectCls =
    "max-w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-sm outline-none focus:border-accent";

  return (
    <section className="flex flex-wrap items-center gap-2.5">
      <div className="relative flex-1 min-w-[220px]">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          aria-label={t("searchLibrary")}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("searchLibrary")}
          className="w-full rounded-xl border border-border-subtle bg-bg-elevated pl-9 pr-3 py-2 text-sm outline-none focus:border-accent"
        />
      </div>

      <select
        aria-label={t("allTypes")}
        value={typeFilter}
        onChange={(e) => onTypeFilterChange(e.target.value)}
        className={selectCls}
      >
        <option value="all">{t("allTypes")}</option>
        <option value="video">Video · YouTube</option>
        <option value="pdf">PDF</option>
        <option value="md">Markdown</option>
        <option value="txt">Text</option>
        <option value="docx">Word (.docx)</option>
        <option value="epub">EPUB</option>
        <option value="html">HTML / Web</option>
        <option value="pptx">PowerPoint (.pptx)</option>
      </select>

      {(hasWebDocs || typeFilter === "html") && (
        <select
          aria-label={t("webKindAll")}
          value={webKindFilter}
          onChange={(e) => onWebKindFilterChange(e.target.value)}
          className={selectCls}
        >
          <option value="all">{t("webKindAll")}</option>
          <option value="article">{t("webKindArticle")}</option>
          <option value="forum">{t("webKindForum")}</option>
          <option value="qa">{t("webKindQa")}</option>
          <option value="social">{t("webKindSocial")}</option>
          <option value="media">{t("webKindMedia")}</option>
          <option value="docs">{t("webKindDocs")}</option>
        </select>
      )}

      <select
        aria-label={t("webReadStatusAll")}
        value={statusFilter}
        onChange={(e) => onStatusFilterChange(e.target.value as ReadStatusFilter)}
        className={selectCls}
      >
        <option value="all">{t("webReadStatusAll")}</option>
        <option value="unread">{t("webReadUnread")}</option>
        <option value="in_progress">{t("webReadInProgress")}</option>
        <option value="completed">{t("webReadCompleted")}</option>
      </select>

      {folders.length > 0 && (
        <select
          aria-label={t("allFolders")}
          value={folderFilter}
          onChange={(e) => onFolderFilterChange(e.target.value)}
          className={selectCls}
        >
          <option value="all">{t("allFolders")}</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      )}

      {tags.length > 0 && (
        <select
          aria-label={t("webAllTags")}
          value={tagFilter}
          onChange={(e) => onTagFilterChange(e.target.value)}
          className={selectCls}
        >
          <option value="all">{t("webAllTags")}</option>
          {tags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
            </option>
          ))}
        </select>
      )}

      <div
        role="group"
        aria-label="View mode"
        className="inline-flex rounded-xl border border-border-subtle bg-bg-elevated p-0.5"
      >
        <button
          type="button"
          title={t("webViewGrid")}
          aria-pressed={viewMode === "grid"}
          onClick={() => onViewModeChange("grid")}
          className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
            viewMode === "grid"
              ? "bg-accent text-accent-foreground"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
        </button>
        <button
          type="button"
          title={t("webViewList")}
          aria-pressed={viewMode === "list"}
          onClick={() => onViewModeChange("list")}
          className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
            viewMode === "list"
              ? "bg-accent text-accent-foreground"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          <List className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
