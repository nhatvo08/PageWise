"use client";

import React from "react";
import { FolderOpen } from "lucide-react";
import { formatPlatformBadge } from "@/components/viewer/web/platform-meta";
import { libraryType } from "../search";
import type { LibraryDoc } from "../types";
import type { LibraryViewMode } from "./LibraryFilterBar";
import {
  DocumentCardActions,
  DocumentCardFooter,
  DocumentCardListRow,
  DocumentCardMediaBadge,
  DocumentCardMeta,
  FILE_BADGE,
  filterVisibleTags,
  resolveVideoSourceKey,
  stopCardEvent,
} from "./DocumentCardParts";

interface DocumentCardProps {
  doc: LibraryDoc;
  viewMode?: LibraryViewMode;
  selected?: boolean;
  refreshing?: boolean;
  onToggleSelect?: (id: string) => void;
  onEdit?: (doc: LibraryDoc) => void;
  onRefresh?: (id: string) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

export const DocumentCard = React.memo(function DocumentCard({
  doc,
  viewMode = "grid",
  selected = false,
  refreshing = false,
  onToggleSelect,
  onEdit,
  onRefresh,
  onDelete,
}: DocumentCardProps) {
  const video = libraryType(doc) === "video";
  const web = !video ? doc.webMeta : null;
  const platformBadge = web ? formatPlatformBadge(web.platform, web.domain) : null;
  const canRefresh = Boolean(
    onRefresh &&
      doc.sourceUrl &&
      doc.fileType === "html" &&
      web?.captureSource !== "clipper" &&
      web?.captureSource !== "mhtml"
  );
  const badge = FILE_BADGE[doc.fileType] || {
    label: doc.fileType.toUpperCase(),
    color: "#5c5952",
  };

  if (viewMode === "list") {
    return (
      <DocumentCardListRow
        doc={doc}
        video={video}
        web={web}
        platformBadge={platformBadge}
        badge={badge}
        selected={selected}
        canRefresh={canRefresh}
        refreshing={refreshing}
        onToggleSelect={onToggleSelect}
        onRefresh={onRefresh}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );
  }

  const tags = filterVisibleTags(doc.tags, video);
  const videoSourceKey = resolveVideoSourceKey(doc.tags);

  return (
    <article
      className={`group relative flex min-w-0 flex-col justify-between gap-3.5 rounded-xl border bg-bg-elevated p-4 transition-colors hover:border-border-strong hover:bg-bg-hover/30 focus-within:border-accent ${
        selected ? "border-accent ring-1 ring-accent" : "border-border-subtle"
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {onToggleSelect && (
              <input
                type="checkbox"
                aria-label={`Select ${doc.title}`}
                checked={selected}
                onClick={stopCardEvent}
                onChange={() => onToggleSelect(doc.id)}
                className="relative z-10 h-3.5 w-3.5 shrink-0 cursor-pointer accent-accent"
              />
            )}
            <DocumentCardMediaBadge
              doc={doc}
              video={video}
              web={web}
              platformBadge={platformBadge}
              badge={badge}
              videoSourceKey={videoSourceKey}
            />
            {!video && doc.folder && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" }}
              >
                <FolderOpen className="h-3 w-3" />
                <span className="truncate max-w-[110px]">{doc.folder}</span>
              </span>
            )}
          </div>

          <DocumentCardActions
            doc={doc}
            canRefresh={canRefresh}
            refreshing={refreshing}
            onRefresh={onRefresh}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>

        {web?.coverImage && (
          <div className="overflow-hidden rounded-lg border border-border-subtle bg-bg-secondary">
            <img
              src={web.coverImage}
              alt=""
              loading="lazy"
              className="h-28 w-full object-cover"
              onError={(e) => {
                (e.currentTarget.parentElement as HTMLElement).style.display = "none";
              }}
            />
          </div>
        )}

        <DocumentCardMeta doc={doc} video={video} web={web} />

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <DocumentCardFooter doc={doc} video={video} />
    </article>
  );
});
