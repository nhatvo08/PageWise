"use client";

import React from "react";
import {
  Bug,
  FolderTree,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Square,
  Wand2,
  Zap,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { SANDBOX_TEMPLATES } from "../templates";

export function SandboxIdeActionBar(props: {
  t: (typeof translations)[keyof typeof translations];
  explorerOpen: boolean;
  activePath: string | null;
  isPythonActive: boolean;
  localPythonReady: boolean;
  isDirty: boolean;
  running: boolean;
  canAskAi: boolean;
  onToggleExplorer: () => void;
  onOpenQuickOpen: () => void;
  onAskAiAboutFile: () => void;
  onSaveFile: () => void;
  onFormatFile: () => void;
  onResetKernels: () => void;
  onInterrupt: (() => void) | null;
  onRunActiveFile: () => void;
  onRunClean: () => void;
  onDebugActiveFile: () => void;
}) {
  const {
    t, explorerOpen, activePath, isPythonActive, localPythonReady, isDirty, running, canAskAi,
  } = props;
  return (
    <div
      className="flex items-center justify-between gap-1 border-b px-1.5 py-1.5 text-xs shrink-0 overflow-x-auto"
      style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={props.onToggleExplorer}
          className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
          style={{ color: explorerOpen ? "var(--accent)" : "var(--text-muted)" }}
          title={t.sandboxToggleExplorer}
          aria-label={t.sandboxToggleExplorer}
        >
          <FolderTree className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={props.onOpenQuickOpen}
          className="hidden @[440px]:inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono cursor-pointer hover:border-[var(--accent)] min-w-0 max-w-[220px]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          title="Quick Open (Ctrl+P)"
        >
          <Search className="h-3 w-3 shrink-0 opacity-60" />
          <span className="truncate">{activePath ?? t.sandboxNoFileSelected}</span>
        </button>
        {isDirty && (
          <span className="hidden @[630px]:inline text-[10px] whitespace-nowrap" style={{ color: "var(--accent)" }}>
            ({t.sandboxUnsaved})
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {activePath && canAskAi && (
          <button
            type="button"
            title={t.sandboxAskAiFile}
            onClick={props.onAskAiAboutFile}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            <Sparkles className="h-3 w-3" />
            <span className="hidden @[720px]:inline">{t.sandboxAskAiFile}</span>
          </button>
        )}
        {isPythonActive && localPythonReady && (
          <button
            type="button"
            onClick={props.onFormatFile}
            className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxFormatCode}
            aria-label={t.sandboxFormatCode}
          >
            <Wand2 className="h-3.5 w-3.5" />
          </button>
        )}
        {activePath && isDirty && (
          <button
            type="button"
            title={t.sandboxSave}
            onClick={props.onSaveFile}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          >
            <Save className="h-3 w-3" />
            <span className="hidden @[520px]:inline">{t.sandboxSave}</span>
          </button>
        )}
        <button
          type="button"
          onClick={props.onResetKernels}
          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-muted)" }}
          title={t.sandboxRestartKernel}
          aria-label={t.sandboxRestartKernel}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {isPythonActive && localPythonReady && !running && (
          <>
            <button
              type="button"
              disabled={!activePath}
              onClick={props.onDebugActiveFile}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)] disabled:opacity-45"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              title={t.sandboxDebugRun}
            >
              <Bug className="h-3 w-3" />
              <span className="hidden @[630px]:inline">Debug</span>
            </button>
            <button
              type="button"
              disabled={!activePath}
              onClick={props.onRunClean}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)] disabled:opacity-45"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              title={t.sandboxRunCleanHint}
            >
              <Zap className="h-3 w-3" />
              <span className="hidden @[760px]:inline">{t.sandboxRunClean}</span>
            </button>
          </>
        )}

        {running && props.onInterrupt ? (
          <button
            type="button"
            onClick={props.onInterrupt}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
            style={{ backgroundColor: "var(--danger)", color: "#ffffff" }}
          >
            <Square className="h-3 w-3 fill-current" />
            <span>{t.sandboxStop}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={running || !activePath}
            onClick={props.onRunActiveFile}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
          >
            {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            <span>{t.sandboxRun}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function SandboxEmptyState({
  welcomeDesc,
  locale,
  onApplyTemplate,
}: {
  welcomeDesc: string;
  locale: "vi" | "en";
  onApplyTemplate: (id: (typeof SANDBOX_TEMPLATES)[number]["id"]) => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center-safe overflow-y-auto gap-3 p-3 text-center text-xs">
      <p className="max-w-sm" style={{ color: "var(--text-muted)" }}>
        {welcomeDesc}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SANDBOX_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onApplyTemplate(tpl.id)}
            className="rounded-full border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {locale === "vi" ? tpl.nameVi : tpl.nameEn}
          </button>
        ))}
      </div>
    </div>
  );
}
