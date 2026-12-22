"use client";

import Link from "next/link";
import {
  ChevronDown, ChevronRight, BookOpen, Folder, ExternalLink, SlidersHorizontal,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteFolderItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

interface PropertyHeaderProps {
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  open: boolean;
  t: ReturnType<typeof useApp>["t"];
  currentFolder: NoteFolderItem | null;
  documentId: string | null;
  unitIndex: number | null;
  linkedDoc: VaultDocSummary | null;
  unitLabel: string;
  categoryMeta: { color: string; label: Record<"vi" | "en", string>; };
  locale: "vi" | "en";
  tags: string[];
  hiddenTagCount: number;
  propEntries: [string, string][];
}

export function PropertyHeader({
  setOpen, open, t, currentFolder, documentId, unitIndex, linkedDoc, unitLabel, categoryMeta,
  locale, tags, hiddenTagCount, propEntries,
}: PropertyHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-80 shrink-0"
        style={{ color: "var(--text-secondary)" }}
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{t("vaultProperties")}</span>
      </button>

      {/* Compact summary pills when collapsed (hidden when expanded to avoid duplicate clutter) */}
      {!open && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] min-w-0">
          {currentFolder && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] max-w-[140px]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-secondary)",
              }}
            >
              <Folder className="h-2.5 w-2.5 shrink-0 opacity-70" />
              <span className="truncate">{currentFolder.name}</span>
            </span>
          )}
          {documentId && (
            <Link
              href={`/reader/${documentId}${unitIndex !== null ? `?unit=${unitIndex}` : ""}`}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium hover:underline max-w-[200px]"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {linkedDoc?.title || t("editorDetailDoc")}
                {unitLabel ? ` · ${unitLabel}` : ""}
              </span>
              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
            </Link>
          )}
          {categoryMeta && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: `color-mix(in srgb, ${categoryMeta.color} 15%, transparent)`,
                color: categoryMeta.color,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: categoryMeta.color }}
              />
              <span>{categoryMeta.label[locale]}</span>
            </span>
          )}
          {tags.slice(0, 4).map((tg) => (
            <span
              key={tg}
              className="rounded-full px-1.5 py-0.5 text-[10px] max-w-[120px] truncate"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-secondary)",
              }}
            >
              #{tg}
            </span>
          ))}
          {hiddenTagCount > 0 && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-muted)",
              }}
            >
              +{hiddenTagCount}
            </span>
          )}
          {propEntries.length > 0 && (
            <span
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-muted)",
              }}
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              <span>{propEntries.length}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
