"use client";

import React from "react";
import { ArtifactOptions } from "./ArtifactOptions";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  GitCompare,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { VersionedStudioArtifact } from "../schemas";
import type { ArtifactViewportPreset } from "./ArtifactPreviewBody";
import type { ArtifactStudioMode } from "./ArtifactStudioShell";

export interface ArtifactToolbarProps {
  artifacts: VersionedStudioArtifact[];
  active: VersionedStudioArtifact;
  siblingCount: number;
  tab: "preview" | "edit" | "diff";
  locale: "vi" | "en";
  mode: ArtifactStudioMode;
  fullscreen: boolean;
  strictCsp: boolean;
  viewport: ArtifactViewportPreset;
  consoleOpen: boolean;
  consoleCount: number;
  consoleHasError: boolean;
  isDirty: boolean;
  savingRevision: boolean;
  savedRevisionOk: boolean;
  copied: boolean;
  savedNote: boolean;
  canPinColumn: boolean;
  canSaveRevision: boolean;
  canSaveToNote: boolean;
  dirtyIds: Set<string>;
  onUndo?: () => void;
  onRedo?: () => void;
  onNew?: () => void;
  onSelectArtifact: (id: string) => void;
  onChangeTab: (tab: "preview" | "edit" | "diff") => void;
  onSaveRevision: () => void;
  onDiscardDraft: () => void;
  onToggleStrictCsp: () => void;
  onChangeViewport: (v: ArtifactViewportPreset) => void;
  onToggleConsole: () => void;
  onOpenNewTab: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onSaveToNote: () => void;
  onTogglePinColumn?: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

export const ArtifactToolbar = React.memo(function ArtifactToolbar(props: ArtifactToolbarProps) {
  const {
    artifacts,
    active,
    siblingCount,
    tab,
    locale,
    fullscreen,
    isDirty,
    savingRevision,
    savedRevisionOk,
    copied,
    canSaveRevision,
    onNew,
    onSelectArtifact,
    onChangeTab,
    onSaveRevision,
    onDiscardDraft,
    onCopy,
    onDownload,
    onToggleFullscreen,
    onClose,
  } = props;
  const isVi = locale === "vi";
  const isBinaryOnly = ["pdf", "image", "audio", "zip"].includes(active.kind);

  return (
    <div
      className="@container flex min-h-12 flex-wrap items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-elevated)",
      }}
    >
      {/* Left: Kind badge + Artifact selector / title + version pill */}
      <div className="flex items-center gap-1.5 min-w-0 basis-full @min-[580px]:basis-32 grow">
        {onNew && (
          <button type="button" title={translations[locale].studioCreate} onClick={onNew}
            className="cursor-pointer rounded-lg p-1.5 hover:bg-[var(--bg-secondary)]">
            <Plus className="size-4" />
          </button>
        )}
        <span
          className="rounded-md px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          {active.kind === "code" || active.kind === "csv" ? active.codeLang : active.kind}
        </span>

        {active.isStreaming && (
          <Loader2
            className="h-3.5 w-3.5 animate-spin shrink-0"
            style={{ color: "var(--accent)" }}
          />
        )}

        {artifacts.length > 1 ? (
          <select
            value={active.id}
            onChange={(e) => onSelectArtifact(e.target.value)}
            className="min-w-0 max-w-[260px] truncate rounded-lg border px-2 py-1 text-xs font-semibold outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title={active.title}
          >
            {artifacts.map((art, i) => (
              <option key={art.id} value={art.id}>
                {props.dirtyIds.has(art.id) ? "● " : ""}#{i + 1} · {art.title}
                {art.totalVersions > 1
                  ? ` (v${art.version}${art.source === "user" ? " ✎" : ""})`
                  : ""}
              </option>
            ))}
          </select>
        ) : (
          <span
            className="text-xs font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
            title={active.title}
          >
            {active.title}
          </span>
        )}

        {active.totalVersions > 1 && (
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-mono shrink-0"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
            title={
              active.source === "user"
                ? isVi
                  ? "Bản chỉnh sửa của bạn"
                  : "Your edited revision"
                : isVi
                  ? "Bản do AI tạo"
                  : "AI generated"
            }
          >
            v{active.version}/{active.totalVersions}
            {active.source === "user" ? " ✎" : ""}
          </span>
        )}
      </div>

      {/* Center: Segmented Preview / Code / Diff switch */}
      {!isBinaryOnly && (
        <div
          className="inline-flex rounded-xl border p-0.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {active.kind !== "code" && (
            <button
              type="button"
              title={isVi ? "Xem" : "Preview"}
              onClick={() => onChangeTab("preview")}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  tab === "preview" ? "var(--accent-soft)" : "transparent",
                color:
                  tab === "preview" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden @min-[690px]:inline">{isVi ? "Xem" : "Preview"}</span>
            </button>
          )}
          <button
            type="button"
            title={isVi ? "Mã" : "Code"}
            onClick={() => onChangeTab("edit")}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                tab === "edit" ? "var(--accent-soft)" : "transparent",
              color: tab === "edit" ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden @min-[690px]:inline">{isVi ? "Mã" : "Code"}</span>
            {isDirty && (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
          </button>
          {(siblingCount > 1 || isDirty) && (
            <button
              type="button"
              title="Diff"
              onClick={() => onChangeTab("diff")}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  tab === "diff" ? "var(--accent-soft)" : "transparent",
                color: tab === "diff" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span className="hidden @min-[690px]:inline">Diff</span>
            </button>
          )}
        </div>
      )}

      {/* Right: Primary actions + overflow popover */}
      <div className="flex flex-wrap items-center gap-0.5">
        {!isBinaryOnly && <>
          <button type="button" className="cursor-pointer rounded-lg p-1.5 hover:bg-[var(--bg-secondary)] disabled:opacity-30"
            title={translations[locale].studioUndo} disabled={!props.onUndo} onClick={props.onUndo}><Undo2 className="size-3.5"/></button>
          <button type="button" className="cursor-pointer rounded-lg p-1.5 hover:bg-[var(--bg-secondary)] disabled:opacity-30"
            title={translations[locale].studioRedo} disabled={!props.onRedo} onClick={props.onRedo}><Redo2 className="size-3.5"/></button>
        </>}
        {isDirty && canSaveRevision && (
          <>
            <button
              type="button"
              onClick={onSaveRevision}
              disabled={savingRevision}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
              title={
                isVi
                  ? "Lưu thành phiên bản mới (Ctrl+S)"
                  : "Save new revision (Ctrl+S)"
              }
            >
              {savingRevision ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : savedRevisionOk ? (
                <Check className="h-3 w-3" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{isVi ? "Lưu" : "Save"}</span>
            </button>
            <button
              type="button"
              onClick={onDiscardDraft}
              className="rounded-lg p-1.5 cursor-pointer opacity-75 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
              title={isVi ? "Hoàn tác thay đổi" : "Discard changes"}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {!isBinaryOnly && (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium cursor-pointer opacity-80 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
            title="Copy"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden @min-[780px]:inline">
              {copied ? (isVi ? "Đã chép" : "Copied") : "Copy"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onDownload}
          className="rounded-lg p-1.5 cursor-pointer opacity-80 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
          title={isVi ? "Tải xuống" : "Download"}
        >
          <Download className="h-3.5 w-3.5" />
        </button>

        <ArtifactOptions {...props} />

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="rounded-lg p-1.5 cursor-pointer opacity-80 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
          title={
            fullscreen
              ? isVi
                ? "Thu nhỏ"
                : "Collapse"
              : isVi
                ? "Mở rộng"
                : "Expand"
          }
        >
          {fullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 cursor-pointer opacity-80 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
          title={isVi ? "Đóng (Esc)" : "Close (Esc)"}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
});
