"use client";

import { useRef, useState } from "react";
import {
  MousePointer2,
  Hand,
  Type,
  FileText,
  BookOpen,
  Highlighter,
  SquareDashed,
  Link2,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Focus,
  Mouse,
  Laptop,
  Magnet,
  Map as MapIcon,
  Check,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { CanvasPreferences, CanvasToolMode } from "./canvas-prefs";

export type CanvasDockPickerMode = "note" | "doc" | "highlight" | "link" | null;

interface CanvasFloatingDockProps {
  toolMode: CanvasToolMode;
  prefs: CanvasPreferences;
  zoom: number;
  hasSelection: boolean;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  highlights: HighlightItem[];
  pickerMode: CanvasDockPickerMode;
  onSetPickerMode: (mode: CanvasDockPickerMode) => void;
  onSetToolMode: (mode: CanvasToolMode) => void;
  onUpdatePrefs: (patch: Partial<CanvasPreferences>) => void;
  onAddText: () => void;
  onAddGroup: () => void;
  onPickNote: (note: NoteItem) => void;
  onPickDoc: (doc: VaultDocSummary) => void;
  onPickHighlight: (hl: HighlightItem) => void;
  onAddLink: (url: string) => void;
  onUploadImageFile: (file: File) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitView: () => void;
  onZoomSelection: () => void;
}

export function CanvasFloatingDock({
  toolMode,
  prefs,
  zoom,
  hasSelection,
  notes,
  documents,
  highlights,
  pickerMode,
  onSetPickerMode,
  onSetToolMode,
  onUpdatePrefs,
  onAddText,
  onAddGroup,
  onPickNote,
  onPickDoc,
  onPickHighlight,
  onAddLink,
  onUploadImageFile,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitView,
  onZoomSelection,
}: CanvasFloatingDockProps) {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const togglePicker = (mode: Exclude<CanvasDockPickerMode, null>) => {
    setQuery("");
    setUrlInput("");
    onSetPickerMode(pickerMode === mode ? null : mode);
  };

  const submitUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    onAddLink(normalized);
    setUrlInput("");
    onSetPickerMode(null);
  };

  return (
    <>
      {/* Hidden image input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImageFile(f);
          e.target.value = "";
        }}
      />

      {/* Bottom-Center Action Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 flex flex-col items-center gap-2"
      >
        {/* Picker Popover above Dock */}
        {pickerMode && (
          <div
            className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border p-2 shadow-2xl space-y-1.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            {pickerMode === "link" ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitUrl();
                    if (e.key === "Escape") onSetPickerMode(null);
                  }}
                  placeholder={t("canvasUrlPromptPlaceholder")}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="button"
                  onClick={submitUrl}
                  className="rounded-lg p-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-contrast, #ffffff)",
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") onSetPickerMode(null);
                  }}
                  placeholder={
                    pickerMode === "note"
                      ? t("vaultFiles")
                      : pickerMode === "doc"
                        ? t("allDocuments")
                        : t("vaultHighlights")
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <div
                  data-canvas-scroll="true"
                  className="max-h-56 overflow-y-auto space-y-0.5"
                >
                  {pickerMode === "note" &&
                    notes
                      .filter((n) =>
                        !query.trim()
                          ? true
                          : (n.title || "")
                              .toLowerCase()
                              .includes(query.trim().toLowerCase())
                      )
                      .slice(0, 40)
                      .map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onPickNote(n);
                            onSetPickerMode(null);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="truncate">
                            {n.title || t("untitledNote")}
                          </span>
                        </button>
                      ))}

                  {pickerMode === "doc" &&
                    documents
                      .filter((d) =>
                        !query.trim()
                          ? true
                          : d.title
                              .toLowerCase()
                              .includes(query.trim().toLowerCase())
                      )
                      .map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            onPickDoc(d);
                            onSetPickerMode(null);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="truncate">{d.title}</span>
                        </button>
                      ))}

                  {pickerMode === "highlight" &&
                    highlights
                      .filter((h) => {
                        if (!query.trim()) return true;
                        const q = query.trim().toLowerCase();
                        return `${h.selectedText} ${h.note} ${h.documentTitle || ""}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .slice(0, 35)
                      .map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => {
                            onPickHighlight(h);
                            onSetPickerMode(null);
                          }}
                          className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <span className="line-clamp-2 leading-snug">
                            &ldquo;{h.selectedText}&rdquo;
                          </span>
                          <span
                            className="text-[10px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {h.documentTitle || "Document"}
                          </span>
                        </button>
                      ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Main Floating Dock Pill */}
        <div
          className="flex items-center gap-1 rounded-2xl border px-2 py-1.5 shadow-xl"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--bg-elevated) 94%, transparent)",
            borderColor: "var(--border-strong)",
            backdropFilter: "blur(10px)",
          }}
        >
          {/* Select / Pan Toggle */}
          <button
            type="button"
            onClick={() => onSetToolMode("select")}
            className="rounded-xl p-2 cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={
              toolMode === "select"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasSelectTool")}
            aria-label={t("canvasSelectTool")}
          >
            <MousePointer2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onSetToolMode("pan")}
            className="rounded-xl p-2 cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={
              toolMode === "pan"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasPanTool")}
            aria-label={t("canvasPanTool")}
          >
            <Hand className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

          {/* Card Creation Buttons */}
          <button
            type="button"
            onClick={() => {
              onSetPickerMode(null);
              onAddText();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            title={t("canvasAddText")}
          >
            <Type className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t("canvasAddText")}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePicker("note")}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={
              pickerMode === "note"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasAddNote")}
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t("canvasAddNote")}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePicker("doc")}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={
              pickerMode === "doc"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasAddDoc")}
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => togglePicker("highlight")}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={
              pickerMode === "highlight"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasAddHighlight")}
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              onSetPickerMode(null);
              onAddGroup();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            title={t("canvasAddGroup")}
          >
            <SquareDashed className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => togglePicker("link")}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={
              pickerMode === "link"
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("canvasAddLink")}
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              onSetPickerMode(null);
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            title={t("canvasAddImage")}
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom-Left Zoom & Input Controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-3 z-30 flex items-center gap-0.5 rounded-xl border p-1 shadow-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
          borderColor: "var(--border-subtle)",
          backdropFilter: "blur(8px)",
        }}
      >
        <button
          type="button"
          onClick={onZoomOut}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetZoom}
          className="w-11 rounded-lg py-1 text-center text-[10px] font-mono font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasResetZoom")}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={onFitView}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          title={t("canvasFitView")}
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        {hasSelection && (
          <button
            type="button"
            onClick={onZoomSelection}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            title={t("canvasZoomSelection")}
          >
            <Focus className="h-3.5 w-3.5" />
          </button>
        )}

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() =>
            onUpdatePrefs({
              inputMode: prefs.inputMode === "mouse" ? "trackpad" : "mouse",
            })
          }
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
          title={
            prefs.inputMode === "mouse"
              ? t("canvasMouseMode")
              : t("canvasTrackpadMode")
          }
        >
          {prefs.inputMode === "mouse" ? (
            <Mouse className="h-3.5 w-3.5" />
          ) : (
            <Laptop className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onUpdatePrefs({ snapEnabled: !prefs.snapEnabled })}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            prefs.snapEnabled
              ? {
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }
              : undefined
          }
          title={t("canvasSnapGrid")}
        >
          <Magnet className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onUpdatePrefs({ showMinimap: !prefs.showMinimap })}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            prefs.showMinimap
              ? {
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }
              : undefined
          }
          title={t("canvasToggleMinimap")}
        >
          <MapIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
}
