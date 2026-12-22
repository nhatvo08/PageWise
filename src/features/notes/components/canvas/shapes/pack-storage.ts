import type { CanvasCustomStencil } from "@/contracts";
import {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapePackFile,
} from "./stencil-schema";

/**
 * Storage adapter interface for user/AI shape packs.
 * v1 uses localStorage (with legacy migration from `pw_canvas_custom_stencils_v1`).
 * SQLite / Vault file backends can implement this same interface later without changing UI or registry.
 */
export interface ShapePackStorage {
  loadPacks(): Promise<ShapePackFile[]> | ShapePackFile[];
  savePacks(packs: ShapePackFile[]): Promise<void> | void;
}

export const SHAPE_PACKS_STORAGE_KEY = "pw_canvas_shape_packs_v1";
const LEGACY_STENCILS_STORAGE_KEY = "pw_canvas_custom_stencils_v1";
const MAX_PACKS = 40;

interface LegacyStencilRecord extends CanvasCustomStencil {
  id?: string;
  width?: number;
  height?: number;
}

export function migrateLegacyStencilsToPack(
  legacyItems: LegacyStencilRecord[]
): ShapePackFile | null {
  const validEntries = legacyItems.filter(
    (item) => typeof item?.svgPath === "string" && item.svgPath.trim().length > 0
  );
  if (validEntries.length === 0) return null;

  const candidate = {
    format: SHAPE_PACK_FORMAT,
    version: SHAPE_PACK_VERSION,
    id: "legacy-custom",
    name: "Legacy Custom Library",
    description: "Auto-migrated from previous custom stencil storage",
    category: {
      id: "legacy_custom",
      labelVi: "Thư viện riêng",
      labelEn: "Custom Library",
      order: 290,
    },
    shapes: validEntries.slice(0, 120).map((item, idx) => {
      const label = (item.name || `Stencil ${idx + 1}`).trim().slice(0, 80);
      const safeId = sanitizeShapeId(item.id || label, `legacy-${idx}`);
      return {
        id: `legacy:${safeId}`,
        labelVi: label,
        labelEn: label,
        defaultW: Math.max(48, Math.min(240, Number(item.width) || 110)),
        defaultH: Math.max(48, Math.min(240, Number(item.height) || 110)),
        keepAspect: true,
        viewBox: item.viewBox || "0 0 100 100",
        primitives: [
          {
            type: "path" as const,
            d: item.svgPath!.trim(),
            fill: "$fill",
            stroke: "$stroke",
          },
        ],
        defaultStyle: {
          labelPosition: "bottom" as const,
        },
      };
    }),
  };

  const parsed = shapePackFileSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function createLocalStorageShapePackStorage(): ShapePackStorage {
  return {
    loadPacks(): ShapePackFile[] {
      if (typeof window === "undefined") return [];
      const packs: ShapePackFile[] = [];
      try {
        const raw = window.localStorage.getItem(SHAPE_PACKS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              const valid = shapePackFileSchema.safeParse(entry);
              if (valid.success) packs.push(valid.data);
            }
          }
        }
      } catch {
        // ignore corrupted storage
      }

      // One-time read-through migration for legacy stencils
      if (packs.length === 0) {
        try {
          const legacyRaw = window.localStorage.getItem(LEGACY_STENCILS_STORAGE_KEY);
          if (legacyRaw) {
            const legacyArr = JSON.parse(legacyRaw);
            if (Array.isArray(legacyArr)) {
              const migrated = migrateLegacyStencilsToPack(legacyArr);
              if (migrated) {
                packs.push(migrated);
                window.localStorage.setItem(SHAPE_PACKS_STORAGE_KEY, JSON.stringify(packs));
              }
            }
          }
        } catch {
          // ignore legacy parse errors
        }
      }

      return packs;
    },

    savePacks(packs: ShapePackFile[]): void {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          SHAPE_PACKS_STORAGE_KEY,
          JSON.stringify(packs.slice(0, MAX_PACKS))
        );
      } catch {
        // ignore quota errors
      }
    },
  };
}

let activeStorage: ShapePackStorage = createLocalStorageShapePackStorage();

export function getShapePackStorage(): ShapePackStorage {
  return activeStorage;
}

/** Swap storage backend (e.g., SQLite API or Vault file sync) without modifying UI or registry. */
export function setShapePackStorage(storage: ShapePackStorage): void {
  activeStorage = storage;
}
