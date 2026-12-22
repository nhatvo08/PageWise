"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, CloudDownload, Download, Layers, Loader2, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  ShapeLibraryCatalogEntry,
  ShapeLibraryGroupMeta,
} from "@/lib/shape-library";
import { apiFetch } from "@/shared/api/http-client";
import {
  CanvasStencilSvg,
  DRAWIO_STENCIL_PATH_RE,
  fetchCompiledCatalog,
  fetchCompiledPack,
  parseShapePackImportAsync,
  serializeShapePackToMxLibrary,
  type ShapePackFile,
} from "./shapes";

interface CanvasDrawioLibraryModalProps {
  open: boolean;
  enabledCompiledIds: Set<string>;
  onToggleCompiledPack: (packId: string, enable: boolean) => Promise<void>;
  onInstallCustomPack: (pack: ShapePackFile) => Promise<void>;
  onClose: () => void;
}

function triggerDownload(fileName: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CanvasDrawioLibraryModal({
  open,
  enabledCompiledIds,
  onToggleCompiledPack,
  onInstallCustomPack,
  onClose,
}: CanvasDrawioLibraryModalProps) {
  const { locale } = useApp();
  const [entries, setEntries] = useState<ShapeLibraryCatalogEntry[]>([]);
  const [groups, setGroups] = useState<ShapeLibraryGroupMeta[]>([]);
  const [totalShapes, setTotalShapes] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [customPath, setCustomPath] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingCatalog(true);
    setErrorMsg(null);
    void fetchCompiledCatalog()
      .then((res) => {
        if (cancelled) return;
        setEntries(res.catalog.packs);
        setGroups(res.groups.filter((g) => g.id !== "custom"));
        setTotalShapes(res.catalog.totalShapes);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to load shape catalog.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (activeGroup !== "all" && item.group !== activeGroup) return false;
      if (!q) return true;
      return (
        item.labelVi.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.sourcePath.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [entries, activeGroup, query]);

  if (!open) return null;

  const handleToggle = async (item: ShapeLibraryCatalogEntry) => {
    const enable = !enabledCompiledIds.has(item.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(item.id);
    try {
      await onToggleCompiledPack(item.id, enable);
      setSuccessMsg(
        enable
          ? locale === "vi"
            ? `Đã bật "${item.labelVi}" (${item.shapeCount} hình khối).`
            : `Enabled "${item.labelEn}" (${item.shapeCount} shapes).`
          : locale === "vi"
            ? `Đã ẩn "${item.labelVi}".`
            : `Disabled "${item.labelEn}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to toggle pack.");
    } finally {
      setBusyId(null);
    }
  };

  const handleExportMx = async (item: ShapeLibraryCatalogEntry) => {
    setBusyId(`exp:${item.id}`);
    try {
      const pack = await fetchCompiledPack(item.id);
      const xml = serializeShapePackToMxLibrary(pack);
      triggerDownload(`${item.id}.mxlibrary.xml`, xml, "application/xml");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to export draw.io XML.");
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadCustomPath = async () => {
    const clean = customPath.trim().replace(/^\/+/, "");
    if (!DRAWIO_STENCIL_PATH_RE.test(clean)) {
      setErrorMsg(
        locale === "vi"
          ? "Đường dẫn không hợp lệ (ví dụ: kubernetes.xml hoặc integration/azure.xml)."
          : "Invalid path (e.g. kubernetes.xml or integration/azure.xml)."
      );
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId("__custom__");
    try {
      const res = await apiFetch<{ path: string; source: string; xml: string }>(
        `/api/notes/drawio-stencils?path=${encodeURIComponent(clean)}`
      );
      const { result, error } = await parseShapePackImportAsync(res.xml, clean);
      if (!result) {
        setErrorMsg(error || "Failed to parse draw.io XML library.");
        return;
      }
      await onInstallCustomPack(result.pack);
      setSuccessMsg(
        locale === "vi"
          ? `Đã nhập "${result.pack.name}" (${result.pack.shapes.length} khối) vào Thư viện riêng.`
          : `Imported "${result.pack.name}" (${result.pack.shapes.length} shapes) into Custom Packs.`
      );
      setCustomPath("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load stencil path.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Layers className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>
                {locale === "vi"
                  ? "Kho thư viện hình khối chuẩn hóa PageWise (Draw.io Compatible)"
                  : "PageWise Standardized Shape Library (Draw.io Compatible)"}
              </span>
            </h3>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {locale === "vi"
                ? `${entries.length} bộ thư viện • ${totalShapes.toLocaleString()} hình khối vector local (nạp on-demand, tương thích 2 chiều draw.io).`
                : `${entries.length} libraries • ${totalShapes.toLocaleString()} local vector shapes (on-demand loading, 2-way draw.io compatible).`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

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
              onChange={(e) => setQuery(e.target.value)}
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
              onClick={() => setActiveGroup("all")}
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
                  onClick={() => setActiveGroup(g.id)}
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
              onChange={(e) => setCustomPath(e.target.value)}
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
              onClick={() => void handleLoadCustomPath()}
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

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {loadingCatalog ? (
            <div className="flex items-center justify-center py-10 text-xs" style={{ color: "var(--text-muted)" }}>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {locale === "vi" ? "Đang tải danh mục thư viện..." : "Loading library catalog..."}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "Không tìm thấy thư viện phù hợp." : "No matching libraries found."}
            </p>
          ) : (
            filtered.map((item) => {
              const enabled = enabledCompiledIds.has(item.id);
              const busy = busyId === item.id;
              const exporting = busyId === `exp:${item.id}`;
              const sizeKb = Math.max(1, Math.round(item.gzipBytes / 1024));
              return (
                <div
                  key={item.id}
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
                        {item.colorMode === "tintable"
                          ? locale === "vi"
                            ? " • Đơn sắc (đổi màu tự động)"
                            : " • Monochrome (themeable)"
                          : locale === "vi"
                            ? " • Đa sắc gốc"
                            : " • Full color"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleExportMx(item)}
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
                      onClick={() => void handleToggle(item)}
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
            })
          )}
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-2.5 text-[10.5px]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <span>
            {locale === "vi"
              ? `Đang bật ${enabledCompiledIds.size} bộ thư viện trên Canvas`
              : `${enabledCompiledIds.size} libraries enabled on Canvas`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-3 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {locale === "vi" ? "Đóng" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
