"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FolderPlus,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import type { PythonEnvDescriptor, PythonPackageInfo } from "../ide-schemas";

interface SandboxPackagesPanelProps {
  locale: "vi" | "en";
  environments: PythonEnvDescriptor[];
  packages: PythonPackageInfo[];
  uvInfo: { available: boolean; version: string | null };
  loading: boolean;
  installing: boolean;
  installLog: string;
  hasRequirementsFile: boolean;
  onRefresh: () => void;
  onSwitchEnv: (executable: string) => void;
  onCreateVenv: () => void;
  onInstallPackages: (specs: string[]) => void;
  onUninstallPackage: (name: string) => void;
  onInstallDevTools: () => void;
  onInstallRequirements: () => void;
}

export const SandboxPackagesPanel = React.memo(function SandboxPackagesPanel({
  locale,
  environments,
  packages,
  uvInfo,
  loading,
  installing,
  installLog,
  hasRequirementsFile,
  onRefresh,
  onSwitchEnv,
  onCreateVenv,
  onInstallPackages,
  onUninstallPackage,
  onInstallDevTools,
  onInstallRequirements,
}: SandboxPackagesPanelProps) {
  const [pkgInput, setPkgInput] = useState("");
  const [filter, setFilter] = useState("");

  const activeEnv = environments.find((e) => e.isActive) ?? environments[0] ?? null;
  const hasWorkspaceVenv = environments.some((e) => e.kind === "workspace_venv");
  const missingDevTools =
    activeEnv && (!activeEnv.tools.jedi || !activeEnv.tools.ruff || !activeEnv.tools.pytest);

  const filteredPkgs = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return packages;
    return packages.filter((p) => p.name.toLowerCase().includes(q));
  }, [packages, filter]);

  const handleInstallSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const specs = pkgInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!specs.length || installing) return;
    onInstallPackages(specs);
    setPkgInput("");
  };

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={activeEnv?.executable ?? ""}
            onChange={(e) => e.target.value && onSwitchEnv(e.target.value)}
            aria-label="Python interpreter"
            className="rounded-lg border px-2 py-1 font-mono text-[11px] outline-none cursor-pointer max-w-[260px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {environments.map((env) => (
              <option key={env.executable} value={env.executable}>
                {env.label}
              </option>
            ))}
          </select>

          {uvInfo.available && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Zap className="h-3 w-3" />
              uv {uvInfo.version}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!hasWorkspaceVenv && (
            <button
              type="button"
              disabled={installing}
              onClick={onCreateVenv}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
              style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
            >
              <FolderPlus className="h-3 w-3" />
              <span>{locale === "vi" ? "Tạo .venv riêng" : "Create .venv"}</span>
            </button>
          )}
          {missingDevTools && (
            <button
              type="button"
              disabled={installing}
              onClick={onInstallDevTools}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" }}
            >
              <Sparkles className="h-3 w-3" />
              <span>{locale === "vi" ? "Cài Jedi + Ruff + Pytest" : "Install Jedi + Ruff + Pytest"}</span>
            </button>
          )}
          {hasRequirementsFile && (
            <button
              type="button"
              disabled={installing}
              onClick={onInstallRequirements}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Download className="h-3 w-3" />
              <span>requirements.txt</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg border p-1 cursor-pointer hover:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)" }}
            title={locale === "vi" ? "Làm mới danh sách" : "Refresh"}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <form
        onSubmit={handleInstallSubmit}
        className="flex items-center gap-2 border-b px-3 py-1.5 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <input
          type="text"
          value={pkgInput}
          onChange={(e) => setPkgInput(e.target.value)}
          placeholder={
            locale === "vi"
              ? "Nhập tên gói (vd: polars scikit-learn scipy)..."
              : "Install packages (e.g. polars scikit-learn scipy)..."
          }
          className="flex-1 rounded-lg border px-2.5 py-1 font-mono text-[11.5px] outline-none"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="submit"
          disabled={installing || !pkgInput.trim()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          {installing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Package className="h-3 w-3" />}
          <span>{uvInfo.available ? "uv install" : "pip install"}</span>
        </button>
      </form>

      {installLog && (
        <pre
          className="m-0 max-h-28 overflow-y-auto border-b px-3 py-2 font-mono text-[11px] whitespace-pre-wrap shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {installLog}
        </pre>
      )}

      <div className="flex items-center justify-between gap-2 px-3 py-1.5 shrink-0">
        <div
          className="flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-0.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <Search className="h-3 w-3 opacity-55" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={locale === "vi" ? `Tìm trong ${packages.length} gói đã cài...` : `Filter ${packages.length} installed packages...`}
            className="w-full bg-transparent text-[11px] outline-none"
          />
        </div>
        {activeEnv && (
          <div className="hidden sm:flex items-center gap-1.5 text-[10.5px]">
            {(["jedi", "ruff", "pytest"] as const).map((tool) => (
              <span
                key={tool}
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono"
                style={{
                  backgroundColor: activeEnv.tools[tool] ? "var(--accent-soft)" : "var(--bg-secondary)",
                  color: activeEnv.tools[tool] ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {activeEnv.tools[tool] && <CheckCircle2 className="h-2.5 w-2.5" />}
                {tool}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle px-3 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
          {filteredPkgs.map((pkg) => (
            <div
              key={pkg.name}
              className="group flex items-center justify-between gap-2 rounded-lg border px-2 py-1 font-mono text-[11px]"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
            >
              <span className="truncate font-medium">{pkg.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] opacity-65">{pkg.version}</span>
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => onUninstallPackage(pkg.name)}
                  className="hidden group-hover:inline-flex rounded p-0.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
                  style={{ color: "var(--danger)" }}
                  title={`Uninstall ${pkg.name}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
