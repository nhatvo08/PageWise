import type { CanvasCamera } from "./canvas-geometry";

export type CanvasInputMode = "trackpad" | "mouse";
export type CanvasToolMode = "select" | "pan" | "shape" | "line" | "pen";

export interface CanvasPreferences {
  inputMode: CanvasInputMode;
  snapEnabled: boolean;
  showMinimap: boolean;
}

const PREFS_KEY = "pw_canvas_prefs_v1";
const CAM_KEY = "pw_canvas_cam_v1";
const MAX_SAVED_CAMS = 50;

export const DEFAULT_CANVAS_PREFS: CanvasPreferences = {
  inputMode: "trackpad",
  snapEnabled: true,
  showMinimap: true,
};

export function makeCanvasId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function loadCanvasPreferences(): CanvasPreferences {
  if (typeof window === "undefined") return DEFAULT_CANVAS_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_CANVAS_PREFS;
    const parsed = JSON.parse(raw) as Partial<CanvasPreferences>;
    return {
      inputMode: parsed.inputMode === "mouse" ? "mouse" : "trackpad",
      snapEnabled: parsed.snapEnabled ?? true,
      showMinimap: parsed.showMinimap ?? true,
    };
  } catch {
    return DEFAULT_CANVAS_PREFS;
  }
}

export function saveCanvasPreferences(prefs: CanvasPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedCamera(canvasId: string): CanvasCamera | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CAM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<
      string,
      { x: number; y: number; zoom: number; ts?: number }
    >;
    const hit = parsed[canvasId];
    if (
      hit &&
      Number.isFinite(hit.x) &&
      Number.isFinite(hit.y) &&
      Number.isFinite(hit.zoom)
    ) {
      return { x: hit.x, y: hit.y, zoom: hit.zoom };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCameraForCanvas(
  canvasId: string,
  cam: CanvasCamera
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(CAM_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Record<
          string,
          { x: number; y: number; zoom: number; ts: number }
        >)
      : {};
    parsed[canvasId] = {
      x: Math.round(cam.x),
      y: Math.round(cam.y),
      zoom: Number(cam.zoom.toFixed(3)),
      ts: Date.now(),
    };
    const entries = Object.entries(parsed);
    if (entries.length > MAX_SAVED_CAMS) {
      entries.sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
      const trimmed = Object.fromEntries(entries.slice(0, MAX_SAVED_CAMS));
      window.localStorage.setItem(CAM_KEY, JSON.stringify(trimmed));
    } else {
      window.localStorage.setItem(CAM_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}
