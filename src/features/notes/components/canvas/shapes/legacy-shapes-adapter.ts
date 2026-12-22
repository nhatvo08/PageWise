import {
  registerShapePack,
  shapeCategoryRegistry,
  shapePackRegistry,
  shapeRegistry,
  type ShapeDefinition,
  type ShapeParamsRecord,
} from "@/core/shapes";
import type { CanvasShapeParams } from "@/contracts";
import {
  CANVAS_SHAPE_CATALOG,
  CANVAS_SHAPE_CATEGORIES,
  isStructuredTableShape,
  isSwimlaneOrContainerShape,
} from "../canvas-shape-catalog";
import { buildShapeDetailPaths } from "../canvas-shape-details";
import { applyShapeControlDrag, getShapeControlHandles } from "../canvas-shape-params";
import { buildShapeSvgPath, getShapeTextPadding } from "../canvas-shape-paths";
import {
  getLegacyPolygonVertices,
  isLegacyEllipticalShape,
} from "../engine/perimeter";
import { getShapePackStorage } from "./pack-storage";
import { shapePackFileToDescriptor, type ShapePackFile } from "./stencil-schema";

let builtinsRegistered = false;
const packDisposers = new Map<string, () => void>();
const listeners = new Set<() => void>();

export function subscribeShapeLibraryChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyShapeLibraryChanged(): void {
  for (const fn of listeners) fn();
}

/**
 * Legacy adapter: registers all ~100 existing built-in Canvas shapes and categories
 * into `shapeCategoryRegistry` and `shapeRegistry` without changing any legacy behavior.
 */
export function ensureBuiltinShapesRegistered(): void {
  if (builtinsRegistered && shapeRegistry.size() > 0) return;

  CANVAS_SHAPE_CATEGORIES.forEach((cat, idx) => {
    shapeCategoryRegistry.register({
      id: cat.key,
      labelVi: cat.labelVi,
      labelEn: cat.labelEn,
      order: idx * 10,
      source: "builtin",
    });
  });

  const defs: ShapeDefinition[] = CANVAS_SHAPE_CATALOG.map((meta) => ({
    id: meta.type,
    category: meta.category,
    labelVi: meta.labelVi,
    labelEn: meta.labelEn,
    defaultW: meta.defaultW,
    defaultH: meta.defaultH,
    defaultText: meta.defaultText,
    defaultTableRows: meta.defaultTableRows,
    defaultStyle: meta.defaultStyle as Record<string, unknown> | undefined,
    source: "builtin",
    isPlainText: meta.type === "plain_text",
    isStructuredTable: isStructuredTableShape(meta.type),
    isSwimlaneOrContainer: isSwimlaneOrContainerShape(meta.type),
    isElliptical: isLegacyEllipticalShape(meta.type),
    buildOutlinePath: (w, h, radius, params) =>
      buildShapeSvgPath(meta.type, w, h, radius, params as CanvasShapeParams | undefined),
    buildDetailPaths: (w, h, params) =>
      buildShapeDetailPaths(meta.type, w, h, params as CanvasShapeParams | undefined),
    getTextPadding: () => getShapeTextPadding(meta.type),
    getControlHandles: (w, h, params, borderRadius) =>
      getShapeControlHandles(
        meta.type,
        w,
        h,
        params as CanvasShapeParams | undefined,
        borderRadius
      ),
    applyControlDrag: (handleId, lx, ly, w, h, current) =>
      applyShapeControlDrag(
        meta.type,
        handleId,
        lx,
        ly,
        w,
        h,
        current as CanvasShapeParams | undefined
      ) as Partial<ShapeParamsRecord>,
    getPolygonVertices: (w, h, params) =>
      getLegacyPolygonVertices(meta.type, w, h, params as CanvasShapeParams | undefined),
  }));

  shapeRegistry.registerMany(defs);
  builtinsRegistered = true;
}

export function registerRuntimeShapePack(pack: ShapePackFile): void {
  ensureBuiltinShapesRegistered();
  const prev = packDisposers.get(pack.id);
  if (prev) prev();
  const dispose = registerShapePack(shapePackFileToDescriptor(pack));
  packDisposers.set(pack.id, dispose);
  notifyShapeLibraryChanged();
}

export function unregisterRuntimeShapePack(packId: string): void {
  const dispose = packDisposers.get(packId);
  if (dispose) {
    dispose();
    packDisposers.delete(packId);
  } else {
    shapePackRegistry.unregister(packId);
  }
  notifyShapeLibraryChanged();
}

export function syncRuntimeShapePacks(packs: ShapePackFile[]): void {
  ensureBuiltinShapesRegistered();
  const keepIds = new Set(packs.map((p) => p.id));
  for (const [id, dispose] of packDisposers.entries()) {
    if (!keepIds.has(id)) {
      dispose();
      packDisposers.delete(id);
    }
  }
  for (const pack of packs) {
    const prev = packDisposers.get(pack.id);
    if (prev) prev();
    packDisposers.set(pack.id, registerShapePack(shapePackFileToDescriptor(pack)));
  }
  notifyShapeLibraryChanged();
}

let packsHydrated = false;
export function ensureCustomPacksHydrated(): ShapePackFile[] {
  ensureBuiltinShapesRegistered();
  const storage = getShapePackStorage();
  const loaded = storage.loadPacks();
  if (loaded instanceof Promise) {
    void loaded.then((packs) => {
      syncRuntimeShapePacks(packs);
    });
    return [];
  }
  if (!packsHydrated) {
    packsHydrated = true;
    syncRuntimeShapePacks(loaded);
  }
  return loaded;
}

export function resetShapeLibraryForTests(): void {
  builtinsRegistered = false;
  packsHydrated = false;
  packDisposers.clear();
  listeners.clear();
  shapePackRegistry.clear();
  shapeRegistry.clear();
  shapeCategoryRegistry.clear();
}
