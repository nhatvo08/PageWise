"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookmarkPlus, Layers, Plus, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import { CanvasDrawioLibraryModal } from "./CanvasDrawioLibraryModal";
import {
  buildShapeEntryFromCanvasNodes, createEmptyCustomPack, deleteCustomShapePackApi,
  fetchCompiledPack, fetchCustomShapePacks, loadEnabledCompiledPackIds,
  parseShapePackImportAsync, saveCustomShapePack, saveEnabledCompiledPackIds,
  syncRuntimeShapePacks, type ShapePackFile,
} from "./shapes";
import { LibraryPacks } from "./LibraryPacks";

export function CanvasCustomLibrarySection({
  selectedNodes = [],
  onInsertCustomStencil,
}: {
  selectedNodes?: JsonCanvasNode[];
  onInsertCustomStencil?: (stencil: CustomLibraryStencil) => void;
}) {
  const { locale } = useApp();
  const [customPacks, setCustomPacks] = useState<ShapePackFile[]>([]);
  const [enabledCompiledIds, setEnabledCompiledIds] = useState<Set<string>>(() => new Set());
  const [visibleLimit, setVisibleLimit] = useState<Record<string, number>>({});
  const [browserOpen, setBrowserOpen] = useState(false);
  const [creatingPack, setCreatingPack] = useState(false);
  const [newPackName, setNewPackName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const customPacksRef = useRef<ShapePackFile[]>([]);
  const compiledPacksRef = useRef<ShapePackFile[]>([]);
  const enabledCompiledIdsRef = useRef<Set<string>>(new Set());

  const commitPacks = (nextCustom: ShapePackFile[], nextCompiled: ShapePackFile[]) => {
    customPacksRef.current = nextCustom;
    compiledPacksRef.current = nextCompiled;
    setCustomPacks(nextCustom);
    syncRuntimeShapePacks([...nextCustom, ...nextCompiled]);
  };

  useEffect(() => {
    let cancelled = false;
    const enabledIds = loadEnabledCompiledPackIds();
    const initialEnabled = new Set(enabledIds);
    enabledCompiledIdsRef.current = initialEnabled;
    setEnabledCompiledIds(initialEnabled);

    void (async () => {
      try {
        const [loadedCustom, loadedCompiled] = await Promise.all([
          fetchCustomShapePacks().catch(() => [] as ShapePackFile[]),
          Promise.all(
            enabledIds.map((id) => fetchCompiledPack(id).catch(() => null))
          ).then((list) => list.filter((p): p is ShapePackFile => p !== null)),
        ]);
        if (cancelled) return;
        // Merge with any packs added/toggled while initial fetch was in-flight
        const existingCustomIds = new Set(customPacksRef.current.map((p) => p.id));
        const mergedCustom = [
          ...customPacksRef.current,
          ...loadedCustom.filter((p) => !existingCustomIds.has(p.id)),
        ];
        const currentEnabled = enabledCompiledIdsRef.current;
        const existingCompiledIds = new Set(compiledPacksRef.current.map((p) => p.id));
        const mergedCompiled = [
          ...compiledPacksRef.current.filter((p) => currentEnabled.has(p.id)),
          ...loadedCompiled.filter(
            (p) => currentEnabled.has(p.id) && !existingCompiledIds.has(p.id)
          ),
        ];
        commitPacks(mergedCustom, mergedCompiled);
      } catch {
        // non-fatal
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleCompiledPack = async (packId: string, enable: boolean) => {
    const pack = enable ? await fetchCompiledPack(packId) : null;
    const nextIds = new Set(enabledCompiledIdsRef.current);
    let nextCompiled = compiledPacksRef.current;
    if (enable && pack) {
      nextIds.add(packId);
      nextCompiled = [pack, ...nextCompiled.filter((p) => p.id !== packId)];
    } else {
      nextIds.delete(packId);
      nextCompiled = nextCompiled.filter((p) => p.id !== packId);
    }
    enabledCompiledIdsRef.current = nextIds;
    setEnabledCompiledIds(nextIds);
    saveEnabledCompiledPackIds([...nextIds]);
    commitPacks(customPacksRef.current, nextCompiled);
  };

  const upsertCustomPack = async (pack: ShapePackFile) => {
    const saved = await saveCustomShapePack(pack);
    const cur = customPacksRef.current;
    const exists = cur.some((p) => p.id === saved.id);
    const next = exists
      ? cur.map((p) => (p.id === saved.id ? saved : p))
      : [saved, ...cur];
    commitPacks(next, compiledPacksRef.current);
    return saved;
  };

  const handleImport = async (file: File) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const { result, error } = await parseShapePackImportAsync(
        await file.text(),
        file.name
      );
      if (!result) {
        setErrorMsg(
          error ||
            (locale === "vi"
              ? "Không tìm thấy định dạng hình khối hợp lệ trong file."
              : "No valid shape library definition found in file.")
        );
        return;
      }
      const saved = await upsertCustomPack(result.pack);
      setNoticeMsg(
        locale === "vi"
          ? `Đã nhập "${saved.name}" (${saved.shapes.length} khối).`
          : `Imported "${saved.name}" (${saved.shapes.length} shapes).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể đọc file thư viện."
            : "Failed to read library file."
      );
    }
  };

  const handleCreateCustomPack = async () => {
    const name = newPackName.trim();
    if (!name) return;
    setErrorMsg(null);
    try {
      const draft = createEmptyCustomPack(name);
      await upsertCustomPack(draft);
      setNewPackName("");
      setCreatingPack(false);
      setNoticeMsg(
        locale === "vi" ? `Đã tạo thư viện "${name}".` : `Created pack "${name}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create pack.");
    }
  };

  const handleSaveSelectionToPack = async (packId?: string) => {
    if (selectedNodes.length === 0) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const curPacks = customPacksRef.current;
      const targetPack =
        (packId ? curPacks.find((p) => p.id === packId) : curPacks[0]) ??
        createEmptyCustomPack(locale === "vi" ? "Thư viện riêng" : "My Shapes");
      const defaultLabel =
        selectedNodes.length === 1
          ? selectedNodes[0].text?.trim().slice(0, 40) ||
            selectedNodes[0].pwCustomStencil?.name ||
            "Shape"
          : `Group (${selectedNodes.length})`;
      const entry = buildShapeEntryFromCanvasNodes(
        selectedNodes,
        defaultLabel,
        targetPack.id
      );
      if (!entry) {
        setErrorMsg(
          locale === "vi"
            ? "Không thể chuyển vùng chọn thành hình khối."
            : "Could not convert selection to shape."
        );
        return;
      }
      const updated: ShapePackFile = {
        ...targetPack,
        shapes: [entry, ...targetPack.shapes],
      };
      await upsertCustomPack(updated);
      setNoticeMsg(
        locale === "vi"
          ? `Đã lưu "${entry.labelVi}" vào "${updated.name}".`
          : `Saved "${entry.labelEn}" to "${updated.name}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save selection.");
    }
  };

  const handleRemoveCustomPack = async (packId: string) => {
    await deleteCustomShapePackApi(packId);
    const next = customPacksRef.current.filter((p) => p.id !== packId);
    commitPacks(next, compiledPacksRef.current);
  };

  const handleRemoveShape = async (packId: string, shapeId: string) => {
    const target = customPacksRef.current.find((p) => p.id === packId);
    if (!target) return;
    const remaining = target.shapes.filter((s) => s.id !== shapeId);
    if (remaining.length === 0) {
      await handleRemoveCustomPack(packId);
      return;
    }
    await upsertCustomPack({ ...target, shapes: remaining });
  };

  const totalCustomShapes = useMemo(
    () => customPacks.reduce((sum, p) => sum + p.shapes.length, 0),
    [customPacks]
  );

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

      <LibraryPacks {...{
        customPacks, visibleLimit, locale, handleRemoveCustomPack, onInsertCustomStencil,
        handleRemoveShape, setVisibleLimit,
      }} />
    </div>
  );
}
