"use client";

import { Check, CloudDownload, Download, Layers, Loader2, Search } from "lucide-react";
import type {
  ShapeLibraryCatalogEntry,
  ShapeLibraryGroupMeta,
} from "@/lib/shape-library";
import { CanvasStencilSvg } from "./shapes";

export function LibraryModalFilters({
  locale,
  entries,
  groups,
  activeGroup,
  query,
  customPath,
  busyId,
  errorMsg,
  successMsg,
  onQueryChange,
  onSelectGroup,
  onCustomPathChange,
  onLoadCustomPath,
}: {
  locale: string;
  entries: ShapeLibraryCatalogEntry[];
  groups: ShapeLibraryGroupMeta[];
  activeGroup: string;
  query: string;
  customPath: string;
  busyId: string | null;
  errorMsg: string | null;
  successMsg: string | null;
  onQueryChange: (value: string) => void;
  onSelectGroup: (groupId: string) => void;
  onCustomPathChange: (value: string) => void;
  onLoadCustomPath: () => void;
}) {
  return (
    <div className="space-y-2 border-b p-3" style={{ borderColor: "var(--border-subtle)" }}>
      <div
        className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-primary)",
        }}
      >
        <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
        <input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={
            locale === "vi"
              ? "Tìm trong 100+ bộ thư viện (kubernetes, azure, tabler, phosphor, fortinet, emoji)..."
              : "Search 100+ libraries (kubernetes, azure, tabler, phosphor, fortinet, emoji)..."
          }
          className="w-full bg-transparent text-xs outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onSelectGroup("all")}
          className="rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
          style={{
            borderColor: activeGroup === "all" ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: activeGroup === "all" ? "var(--accent)" : "var(--bg-primary)",
            color: activeGroup === "all" ? "#ffffff" : "var(--text-secondary)",
          }}
        >
          {locale === "vi" ? "Tất cả" : "All"} ({entries.length})
        </button>
        {groups.map((g) => {
          const count = entries.filter((e) => e.group === g.id).length;
          if (count === 0) return null;
          const active = activeGroup === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectGroup(g.id)}
              className="rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
              style={{
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: active ? "var(--accent)" : "var(--bg-primary)",
                color: active ? "#ffffff" : "var(--text-secondary)",
              }}
            >
              {locale === "vi" ? g.labelVi : g.labelEn} ({count})
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          value={customPath}
          onChange={(e) => onCustomPathChange(e.target.value)}
          placeholder="libs/... (e.g. kubernetes.xml or integration/databases.xml)"
          className="flex-1 rounded-lg border px-2.5 py-1 text-[11px] outline-none"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-primary)",
          }}
        />
        <button
          type="button"
          disabled={!customPath.trim() || busyId !== null}
          onClick={onLoadCustomPath}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <CloudDownload className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Nhập từ path" : "Import path"}</span>
        </button>
      </div>

      {errorMsg && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {errorMsg}
        </p>
      )}
      {successMsg && (
        <p className="text-[11px]" style={{ color: "var(--accent)" }}>
          {successMsg}
        </p>
      )}
    </div>
  );
}

export function LibraryCatalogItemRow({
  item,
  locale,
  enabled,
  busyId,
  onToggle,
  onExportMx,
}: {
  item: ShapeLibraryCatalogEntry;
  locale: string;
  enabled: boolean;
  busyId: string | null;
  onToggle: (item: ShapeLibraryCatalogEntry) => void;
  onExportMx: (item: ShapeLibraryCatalogEntry) => void;
}) {
  const busy = busyId === item.id;
  const exporting = busyId === `exp:${item.id}`;
  const sizeKb = Math.max(1, Math.round(item.gzipBytes / 1024));
  const colorLabel =
    item.colorMode === "tintable"
      ? locale === "vi"
        ? " • Đơn sắc (đổi màu tự động)"
        : " • Monochrome (themeable)"
      : locale === "vi"
        ? " • Đa sắc gốc"
        : " • Full color";

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl border p-2"
      style={{
        borderColor: enabled ? "var(--accent)" : "var(--border-subtle)",
        backgroundColor: "var(--bg-primary)",
      }}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-elevated)",
          }}
        >
          {item.previewSvg?.svgBody ? (
            <CanvasStencilSvg
              svgBody={item.previewSvg.svgBody}
              colorMode={item.previewSvg.colorMode}
              viewBox={item.previewSvg.viewBox}
              fill="var(--bg-primary)"
              stroke="var(--text-primary)"
              strokeWidth={1.6}
              className="h-6 w-6"
            />
          ) : (
            <Layers className="h-4 w-4" style={{ color: "var(--text-muted)" }} />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold">
              {locale === "vi" ? item.labelVi : item.labelEn}
            </span>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-medium"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-muted)",
              }}
            >
              {item.shapeCount} • {sizeKb} KB
            </span>
          </div>
          <p className="truncate text-[10.5px]" style={{ color: "var(--text-muted)" }}>
            {item.sourcePath}
            {colorLabel}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={busyId !== null}
          onClick={() => onExportMx(item)}
          title={
            locale === "vi"
              ? "Xuất ra draw.io .xml (<mxlibrary>)"
              : "Export draw.io .xml (<mxlibrary>)"
          }
          className="rounded-lg border p-1.5 hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
        >
          {exporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          disabled={busyId !== null}
          onClick={() => onToggle(item)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
          style={{
            borderColor: enabled ? "var(--accent)" : "var(--border-strong)",
            color: enabled ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : enabled ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <CloudDownload className="h-3.5 w-3.5" />
          )}
          <span>
            {busy
              ? "..."
              : enabled
                ? locale === "vi"
                  ? "Đang bật"
                  : "Enabled"
                : locale === "vi"
                  ? "Bật bộ này"
                  : "Enable"}
          </span>
        </button>
      </div>
    </div>
  );
}
