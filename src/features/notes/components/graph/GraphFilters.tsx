"use client";

import { Search } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface GraphFiltersProps {
  compact: boolean;
  searchFilter: string;
  setSearchFilter: React.Dispatch<React.SetStateAction<string>>;
  t: ReturnType<typeof useApp>["t"];
  centerNoteId: string | null;
  depth: number;
  setDepth: React.Dispatch<React.SetStateAction<number>>;
  includeGhosts: boolean;
  setIncludeGhosts: React.Dispatch<React.SetStateAction<boolean>>;
  includeDocuments: boolean;
  setIncludeDocuments: React.Dispatch<React.SetStateAction<boolean>>;
  includeTags: boolean;
  setIncludeTags: React.Dispatch<React.SetStateAction<boolean>>;
  includeOrphans: boolean;
  setIncludeOrphans: (value: boolean | ((prev: boolean) => boolean)) => void;
  repel: number;
  setRepel: (value: number | ((prev: number) => number)) => void;
  linkDist: number;
  setLinkDist: React.Dispatch<React.SetStateAction<number>>;
}

export function GraphFilters({
  compact, searchFilter, setSearchFilter, t, centerNoteId, depth, setDepth, includeGhosts,
  setIncludeGhosts, includeDocuments, setIncludeDocuments, includeTags, setIncludeTags,
  includeOrphans, setIncludeOrphans, repel, setRepel, linkDist, setLinkDist,
}: GraphFiltersProps) {
  return (
    <div
      className={`absolute z-20 rounded-xl border shadow-lg text-[11px] max-w-[calc(100%-1.25rem)] max-h-[calc(100%-3.25rem)] overflow-y-auto ${
        compact
          ? "right-2.5 top-11 w-44 p-2 space-y-1.5"
          : "left-2.5 top-2.5 w-56 p-2.5 space-y-2"
      }`}
      style={{
        backgroundColor:
          "color-mix(in srgb, var(--bg-elevated) 95%, transparent)",
        borderColor: "var(--border-strong)",
        color: "var(--text-primary)",
        backdropFilter: "blur(8px)",
      }}
    >
      {!compact && (
        <div
          className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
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
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder={t("graphSearchPlaceholder")}
            className="w-full bg-transparent text-[11px] outline-none"
          />
        </div>
      )}

      {centerNoteId && (
        <label className="flex items-center justify-between gap-2">
          <span style={{ color: "var(--text-secondary)" }}>
            {t("graphDepthLabel")}: <strong>{depth}</strong>
          </span>
          <input
            type="range"
            min={1}
            max={3}
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
            className="w-24 accent-[var(--accent)]"
          />
        </label>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={includeGhosts}
            onChange={(e) => setIncludeGhosts(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>{t("graphFilterGhosts")}</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={includeDocuments}
            onChange={(e) => setIncludeDocuments(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>{t("graphFilterDocs")}</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={includeTags}
            onChange={(e) => setIncludeTags(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>{t("graphFilterTags")}</span>
        </label>
        {!centerNoteId && (
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeOrphans}
              onChange={(e) => setIncludeOrphans(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>{t("graphFilterOrphans")}</span>
          </label>
        )}
      </div>

      {!compact && (
        <div
          className="space-y-1 border-t pt-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <label className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--text-muted)" }}>Repel</span>
            <input
              type="range"
              min={300}
              max={8800}
              step={200}
              value={repel}
              onChange={(e) => setRepel(Number(e.target.value))}
              className="w-24 accent-[var(--accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--text-muted)" }}>Link dist</span>
            <input
              type="range"
              min={45}
              max={180}
              step={5}
              value={linkDist}
              onChange={(e) => setLinkDist(Number(e.target.value))}
              className="w-24 accent-[var(--accent)]"
            />
          </label>
        </div>
      )}

      {/* Legend */}
      <div
        className="flex flex-wrap items-center gap-2 border-t pt-1.5 text-[10px]"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
          {t("graphFilterNotes")}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rotate-45 bg-amber-600" />
          {t("graphFilterDocs")}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-600" />
          {t("graphFilterTags")}
        </span>
      </div>
    </div>
  );
}
