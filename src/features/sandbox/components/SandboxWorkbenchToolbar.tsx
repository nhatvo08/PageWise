"use client";

import React from "react";
import {
  BookOpen,
  Code2,
  Download,
  Maximize2,
  Minimize2,
  Shield,
  ShieldOff,
  Terminal,
  X,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { getSandboxExportZipUrl } from "../api";
import { SANDBOX_TEMPLATES } from "../templates";
import type { PythonEnvDescriptor } from "../ide-schemas";
import type { SandboxCapabilitiesStatus, SandboxTemplateId } from "../schemas";
import type { SandboxWorkbenchMode } from "../hooks/useSandboxWorkspace";
import type { PythonEngineMode } from "../hooks/useSandboxWorkspaceHelpers";

interface SandboxWorkbenchToolbarProps {
  sessionId: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  mode: SandboxWorkbenchMode;
  onChangeMode: (mode: SandboxWorkbenchMode) => void;
  capabilities: SandboxCapabilitiesStatus;
  pythonEngine: PythonEngineMode;
  onChangePythonEngine: (engine: PythonEngineMode) => void;
  environments?: PythonEnvDescriptor[];
  onSwitchEnvironment?: (executable: string) => void;
  strictOffline: boolean;
  onToggleStrictOffline: () => void;
  hasFiles: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onApplyTemplate: (templateId: SandboxTemplateId) => void;
  onClose?: () => void;
  headerLeftExtra?: React.ReactNode;
}

export const SandboxWorkbenchToolbar = React.memo(function SandboxWorkbenchToolbar({
  sessionId,
  projectId,
  locale,
  mode,
  onChangeMode,
  capabilities,
  pythonEngine,
  onChangePythonEngine,
  environments = [],
  onSwitchEnvironment,
  strictOffline,
  onToggleStrictOffline,
  hasFiles,
  fullscreen,
  onToggleFullscreen,
  onApplyTemplate,
  onClose,
  headerLeftExtra,
}: SandboxWorkbenchToolbarProps) {
  const t = translations[locale];

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0 text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {headerLeftExtra}
        <div className="flex items-center gap-1.5 font-semibold">
          <Terminal className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <span className="truncate">{t.sandboxTitle}</span>
        </div>

        {/* Dual-Mode Switcher: IDE | Notebook */}
        <div
          className="inline-flex rounded-lg border p-0.5 text-[11px]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Sandbox mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ide"}
            onClick={() => onChangeMode("ide")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: mode === "ide" ? "var(--bg-primary)" : "transparent",
              color: mode === "ide" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Code2 className="h-3 w-3" />
            <span>{t.sandboxModeIde}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "notebook"}
            onClick={() => onChangeMode("notebook")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: mode === "notebook" ? "var(--bg-primary)" : "transparent",
              color: mode === "notebook" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <BookOpen className="h-3 w-3" />
            <span>{t.sandboxModeNotebook}</span>
          </button>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex max-w-full items-center gap-1 overflow-x-auto [&>*]:shrink-0">
        <select
          value=""
          onChange={(e) => {
            const id = e.target.value as SandboxTemplateId;
            if (id) onApplyTemplate(id);
          }}
          aria-label={t.sandboxTemplates}
          className="max-w-28 rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <option value="">+ {t.sandboxTemplates}</option>
          {SANDBOX_TEMPLATES.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {locale === "vi" ? tpl.nameVi : tpl.nameEn}
            </option>
          ))}
        </select>

        {capabilities.localRuntimeEnabled && capabilities.localPythonAvailable && (
          <select
            value={pythonEngine}
            onChange={(e) => onChangePythonEngine(e.target.value as PythonEngineMode)}
            aria-label={t.sandboxPyEngineToggleTitle}
            title={t.sandboxPyEngineToggleTitle}
            className="rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="local">
              {t.sandboxPyEngineLocal}
              {capabilities.localPythonVersion ? ` ${capabilities.localPythonVersion}` : ""}
            </option>
            <option value="pyodide">{t.sandboxPyEnginePyodide}</option>
          </select>
        )}

        {pythonEngine === "local" && environments.length > 1 && onSwitchEnvironment && (
          <select
            value={environments.find((e) => e.isActive)?.executable ?? environments[0].executable}
            onChange={(e) => onSwitchEnvironment(e.target.value)}
            aria-label="Python interpreter"
            title="Switch Python interpreter / .venv"
            className="hidden @[600px]:block rounded-lg border px-2 py-1 font-mono text-[10.5px] outline-none cursor-pointer max-w-[170px]"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
          >
            {environments.map((env) => (
              <option key={env.executable} value={env.executable}>
                {env.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={onToggleStrictOffline}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer"
          style={{
            backgroundColor: strictOffline ? "var(--accent-soft)" : "transparent",
            borderColor: strictOffline ? "var(--accent)" : "var(--border-subtle)",
            color: strictOffline ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={t.sandboxStrictOfflineToggle}
        >
          {strictOffline ? <Shield className="h-3 w-3" /> : <ShieldOff className="h-3 w-3" />}
          <span className="hidden @[520px]:inline">{strictOffline ? "Offline" : "CDN"}</span>
        </button>

        {sessionId && hasFiles && (
          <a
            href={getSandboxExportZipUrl(sessionId, projectId)}
            download
            className="rounded-lg p-1.5 hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxExportZip}
            aria-label={t.sandboxExportZip}
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
          title={fullscreen ? t.sandboxExitFullscreen : t.sandboxFullscreen}
          aria-label={fullscreen ? t.sandboxExitFullscreen : t.sandboxFullscreen}
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxClose}
            aria-label={t.sandboxClose}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
});
