"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { JsonCanvasNode } from "@/contracts";
import {
  buildShapeEntryFromCanvasNodes,
  createEmptyCustomPack,
  deleteCustomShapePackApi,
  fetchCompiledPack,
  fetchCustomShapePacks,
  loadEnabledCompiledPackIds,
  parseShapePackImportAsync,
  saveCustomShapePack,
  saveEnabledCompiledPackIds,
  syncRuntimeShapePacks,
  type ShapePackFile,
} from "./shapes";

function mergeInFlightPacks(
  currentCustom: ShapePackFile[],
  loadedCustom: ShapePackFile[],
  currentCompiled: ShapePackFile[],
  loadedCompiled: ShapePackFile[],
  currentEnabled: Set<string>
): { mergedCustom: ShapePackFile[]; mergedCompiled: ShapePackFile[] } {
  const existingCustomIds = new Set(currentCustom.map((p) => p.id));
  const mergedCustom = [
    ...currentCustom,
    ...loadedCustom.filter((p) => !existingCustomIds.has(p.id)),
  ];
  const existingCompiledIds = new Set(currentCompiled.map((p) => p.id));
  const mergedCompiled = [
    ...currentCompiled.filter((p) => currentEnabled.has(p.id)),
    ...loadedCompiled.filter(
      (p) => currentEnabled.has(p.id) && !existingCompiledIds.has(p.id)
    ),
  ];
  return { mergedCustom, mergedCompiled };
}

function resolveDefaultSelectionLabel(selectedNodes: JsonCanvasNode[]): string {
  if (selectedNodes.length === 1) {
    return (
      selectedNodes[0].text?.trim().slice(0, 40) ||
      selectedNodes[0].pwCustomStencil?.name ||
      "Shape"
    );
  }
  return `Group (${selectedNodes.length})`;
}

async function fetchInitialPacks(enabledIds: string[]) {
  const [loadedCustom, loadedCompiled] = await Promise.all([
    fetchCustomShapePacks().catch(() => [] as ShapePackFile[]),
    Promise.all(
      enabledIds.map((id) => fetchCompiledPack(id).catch(() => null))
    ).then((list) => list.filter((p): p is ShapePackFile => p !== null)),
  ]);
  return { loadedCustom, loadedCompiled };
}

async function importPackFromFile(
  file: File,
  locale: string,
  upsertCustomPack: (pack: ShapePackFile) => Promise<ShapePackFile>
): Promise<{ error?: string; notice?: string }> {
  try {
    const { result, error } = await parseShapePackImportAsync(await file.text(), file.name);
    if (!result) {
      return {
        error:
          error ||
          (locale === "vi"
            ? "Không tìm thấy định dạng hình khối hợp lệ trong file."
            : "No valid shape library definition found in file."),
      };
    }
    const saved = await upsertCustomPack(result.pack);
    return {
      notice:
        locale === "vi"
          ? `Đã nhập "${saved.name}" (${saved.shapes.length} khối).`
          : `Imported "${saved.name}" (${saved.shapes.length} shapes).`,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể đọc file thư viện."
            : "Failed to read library file.",
    };
  }
}

async function saveNodesToPack(
  selectedNodes: JsonCanvasNode[],
  curPacks: ShapePackFile[],
  locale: string,
  upsertCustomPack: (pack: ShapePackFile) => Promise<ShapePackFile>,
  packId?: string
): Promise<{ error?: string; notice?: string }> {
  try {
    const targetPack =
      (packId ? curPacks.find((p) => p.id === packId) : curPacks[0]) ??
      createEmptyCustomPack(locale === "vi" ? "Thư viện riêng" : "My Shapes");
    const entry = buildShapeEntryFromCanvasNodes(
      selectedNodes,
      resolveDefaultSelectionLabel(selectedNodes),
      targetPack.id
    );
    if (!entry) {
      return {
        error:
          locale === "vi"
            ? "Không thể chuyển vùng chọn thành hình khối."
            : "Could not convert selection to shape.",
      };
    }
    const updated: ShapePackFile = { ...targetPack, shapes: [entry, ...targetPack.shapes] };
    await upsertCustomPack(updated);
    return {
      notice:
        locale === "vi"
          ? `Đã lưu "${entry.labelVi}" vào "${updated.name}".`
          : `Saved "${entry.labelEn}" to "${updated.name}".`,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save selection." };
  }
}

export function useCustomLibraryPacks(
  locale: string,
  selectedNodes: JsonCanvasNode[]
) {
  const [customPacks, setCustomPacks] = useState<ShapePackFile[]>([]);
  const [enabledCompiledIds, setEnabledCompiledIds] = useState<Set<string>>(() => new Set());
  const [creatingPack, setCreatingPack] = useState(false);
  const [newPackName, setNewPackName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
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

    void fetchInitialPacks(enabledIds)
      .then(({ loadedCustom, loadedCompiled }) => {
        if (cancelled) return;
        const { mergedCustom, mergedCompiled } = mergeInFlightPacks(
          customPacksRef.current,
          loadedCustom,
          compiledPacksRef.current,
          loadedCompiled,
          enabledCompiledIdsRef.current
        );
        commitPacks(mergedCustom, mergedCompiled);
      })
      .catch(() => {
        // non-fatal
      });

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
    const next = exists ? cur.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...cur];
    commitPacks(next, compiledPacksRef.current);
    return saved;
  };

  const handleImport = async (file: File) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    const outcome = await importPackFromFile(file, locale, upsertCustomPack);
    if (outcome.error) setErrorMsg(outcome.error);
    if (outcome.notice) setNoticeMsg(outcome.notice);
  };

  const handleCreateCustomPack = async () => {
    const name = newPackName.trim();
    if (!name) return;
    setErrorMsg(null);
    try {
      await upsertCustomPack(createEmptyCustomPack(name));
      setNewPackName("");
      setCreatingPack(false);
      setNoticeMsg(locale === "vi" ? `Đã tạo thư viện "${name}".` : `Created pack "${name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create pack.");
    }
  };

  const handleSaveSelectionToPack = async (packId?: string) => {
    if (selectedNodes.length === 0) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    const outcome = await saveNodesToPack(
      selectedNodes,
      customPacksRef.current,
      locale,
      upsertCustomPack,
      packId
    );
    if (outcome.error) setErrorMsg(outcome.error);
    if (outcome.notice) setNoticeMsg(outcome.notice);
  };

  const handleRemoveCustomPack = async (packId: string) => {
    await deleteCustomShapePackApi(packId);
    commitPacks(customPacksRef.current.filter((p) => p.id !== packId), compiledPacksRef.current);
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

  return {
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
  };
}
