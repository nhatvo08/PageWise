"use client";

import { useRef, useState } from "react";
import { BookmarkPlus, Layers, Plus, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import { CanvasDrawioLibraryModal } from "./CanvasDrawioLibraryModal";
import { LibraryPacks } from "./LibraryPacks";
import { useCustomLibraryPacks } from "./CanvasCustomLibrarySectionHelpers";

export function CanvasCustomLibrarySection({
  selectedNodes = [],
  onInsertCustomStencil,
}: {
  selectedNodes?: JsonCanvasNode[];
  onInsertCustomStencil?: (stencil: CustomLibraryStencil) => void;
}) {
  const { locale } = useApp();
  const [visibleLimit, setVisibleLimit] = useState<Record<string, number>>({});
  const [browserOpen, setBrowserOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const {
    customPacks,
    enabledCompiledIds,
    creatingPack,
    setCreatingPack,
    newPackName,
    setNewPackName,
    errorMsg,
    noticeMsg,
    totalCustomShapes,
    handleToggleCompiledPack,
    upsertCustomPack,
    handleImport,
    handleCreateCustomPack,
    handleSaveSelectionToPack,
    handleRemoveCustomPack,
    handleRemoveShape,
  } = useCustomLibraryPacks(locale, selectedNodes);

  return (
    <div
      className="rounded-xl border p-2 space-y-1.5"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-primary)",
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className="text-[10px] font-bold uppercase tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          {locale === "vi" ? "Thư viện riêng" : "Custom Packs"} ({totalCustomShapes})
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setBrowserOpen(true)}
            title={
              locale === "vi"
                ? "Mở kho 103 bộ thư viện chuẩn hóa (Draw.io Compatible)"
                : "Browse 103 standardized libraries (Draw.io Compatible)"
            }
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Layers className="h-3 w-3" />
            <span>{locale === "vi" ? "Kho Libs" : "Libs"}</span>
          </button>
          <button
            type="button"
            onClick={() => setCreatingPack((v) => !v)}
            title={locale === "vi" ? "Tạo pack riêng mới" : "Create custom pack"}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            title={locale === "vi" ? "Nhập .json / .xml / .svg" : "Import .json / .xml / .svg"}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Upload className="h-3 w-3" />
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".json,.svg,.xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImport(f);
            e.target.value = "";
          }}
        />
      </div>

      {creatingPack && (
        <div className="flex items-center gap-1">
          <input
            value={newPackName}
            onChange={(e) => setNewPackName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleCreateCustomPack();
            }}
            placeholder={locale === "vi" ? "Tên bộ thư viện mới..." : "New pack name..."}
            className="flex-1 rounded border px-1.5 py-0.5 text-[10px] outline-none"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-elevated)",
            }}
          />
          <button
            type="button"
            onClick={() => void handleCreateCustomPack()}
            className="rounded px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--accent)" }}
          >
            {locale === "vi" ? "Tạo" : "Add"}
          </button>
        </div>
      )}

      {selectedNodes.length > 0 && (
        <button
          type="button"
          onClick={() => void handleSaveSelectionToPack()}
          className="flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            borderColor: "var(--accent)",
            color: "var(--accent)",
            backgroundColor: "var(--bg-elevated)",
          }}
        >
          <BookmarkPlus className="h-3 w-3" />
          <span>
            {locale === "vi"
              ? `Lưu vùng chọn (${selectedNodes.length}) thành shape`
              : `Save selection (${selectedNodes.length}) as shape`}
          </span>
        </button>
      )}

      <p className="text-[9px] leading-snug" style={{ color: "var(--text-muted)" }}>
        {locale === "vi"
          ? `Kho chuẩn: ${enabledCompiledIds.size} bộ đang bật • Hỗ trợ JSON v2, Draw.io XML, SVG.`
          : `Library: ${enabledCompiledIds.size} enabled • Supports JSON v2, Draw.io XML, SVG.`}
      </p>

      <CanvasDrawioLibraryModal
        open={browserOpen}
        enabledCompiledIds={enabledCompiledIds}
        onToggleCompiledPack={handleToggleCompiledPack}
        onInstallCustomPack={async (pack) => {
          await upsertCustomPack(pack);
        }}
        onClose={() => setBrowserOpen(false)}
      />

      {errorMsg && (
        <p className="text-[9.5px]" style={{ color: "var(--danger)" }}>
          {errorMsg}
        </p>
      )}
      {noticeMsg && (
        <p className="text-[9.5px]" style={{ color: "var(--accent)" }}>
          {noticeMsg}
        </p>
      )}

      <LibraryPacks
        {...{
          customPacks,
          visibleLimit,
          locale,
          handleRemoveCustomPack,
          onInsertCustomStencil,
          handleRemoveShape,
          setVisibleLimit,
        }}
      />
    </div>
  );
}
