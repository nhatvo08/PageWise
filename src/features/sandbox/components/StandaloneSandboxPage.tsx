"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FolderCode,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { translations } from "@/lib/i18n/translations";
import {
  createSandboxWorkspaceApi,
  deleteSandboxWorkspaceApi,
  listSandboxWorkspacesApi,
} from "../ide-api";
import type { SandboxWorkspaceRecord } from "../ide-schemas";
import type { SandboxTemplateId } from "../schemas";
import { SANDBOX_TEMPLATES } from "../templates";
import { SandboxWorkbench } from "./SandboxWorkbench";

export function StandaloneSandboxPage() {
  const { locale, theme } = useApp();
  const isDark = theme === "dark";
  const t = translations[locale];

  const [workspaces, setWorkspaces] = useState<SandboxWorkspaceRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTemplate, setNewTemplate] = useState<SandboxTemplateId | "">("");

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSandboxWorkspacesApi({ ensureDefault: true, locale });
      setWorkspaces(res.workspaces);
      setActiveId((curr) =>
        curr && res.workspaces.some((w) => w.id === curr)
          ? curr
          : (res.workspaces[0]?.id ?? null)
      );
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void loadWorkspaces();
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("new") === "1") setCreating(true);
    }
  }, [loadWorkspaces]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim() || `Python Project ${workspaces.length + 1}`;
    const res = await createSandboxWorkspaceApi({
      name,
      templateId: newTemplate || undefined,
      locale,
    });
    setWorkspaces((prev) => [res.workspace, ...prev]);
    setActiveId(res.workspace.id);
    setNewName("");
    setNewTemplate("");
    setCreating(false);
  };

  const handleDelete = async (id: string) => {
    await deleteSandboxWorkspaceApi(id);
    const remaining = workspaces.filter((w) => w.id !== id);
    if (remaining.length === 0) {
      await loadWorkspaces();
      return;
    }
    setWorkspaces(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
  };

  const activeWorkspace = workspaces.find((w) => w.id === activeId) ?? null;

  return (
    <div
      className="flex h-[calc(100vh-1px)] w-full overflow-hidden"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      {sidebarOpen && (
        <aside
          className="flex h-full w-60 shrink-0 flex-col border-r select-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <div
            className="flex items-center justify-between gap-2 border-b px-3 py-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center gap-2 font-semibold text-xs">
              <TerminalSquare className="h-4 w-4 text-[var(--accent)]" />
              <span>{t.sandboxWorkspacesTitle}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                style={{ color: "var(--accent)" }}
                title={t.sandboxNewWorkspace}
                aria-label={t.sandboxNewWorkspace}
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                style={{ color: "var(--text-muted)" }}
                title="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
          </div>

          {creating && (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="border-b p-2.5 space-y-2 text-xs"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-elevated)" }}
            >
              <input
                autoFocus
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.sandboxWorkspaceNamePlaceholder}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <select
                value={newTemplate}
                onChange={(e) => setNewTemplate(e.target.value as SandboxTemplateId | "")}
                className="w-full rounded-lg border px-2 py-1.5 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <option value="">{t.sandboxStarterDefault}</option>
                {SANDBOX_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {locale === "vi" ? tpl.nameVi : tpl.nameEn}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {locale === "vi" ? "Hủy" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
                >
                  {locale === "vi" ? "Tạo" : "Create"}
                </button>
              </div>
            </form>
          )}

          <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-2 space-y-1">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-xs" style={{ color: "var(--text-muted)" }}>
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                <span>{locale === "vi" ? "Đang tải..." : "Loading..."}</span>
              </div>
            ) : (
              workspaces.map((ws) => {
                const active = ws.id === activeId;
                return (
                  <div
                    key={ws.id}
                    onClick={() => setActiveId(ws.id)}
                    className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--accent-soft)" : "transparent",
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                        <FolderCode className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{ws.name}</span>
                      </div>
                      <div className="text-[10px] opacity-65 truncate mt-0.5">
                        {ws.fileCount} {locale === "vi" ? "tệp" : "files"}
                        {ws.venvPath ? " · .venv" : ""}
                      </div>
                    </div>
                    {workspaces.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(ws.id);
                        }}
                        className="hidden group-hover:inline-flex rounded p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                        style={{ color: "var(--danger)" }}
                        title={t.sandboxDelete}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      <main className="flex-1 min-w-0 h-full overflow-hidden">
        {activeWorkspace ? (
          <SandboxWorkbench
            key={activeWorkspace.sessionId}
            sessionId={activeWorkspace.sessionId}
            locale={locale}
            isDark={isDark}
            onFilesMutated={() => void loadWorkspaces()}
            headerLeftExtra={
              !sidebarOpen ? (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{ color: "var(--text-secondary)" }}
                  title="Show workspaces"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: "var(--text-muted)" }}>
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            <span>{locale === "vi" ? "Đang khởi tạo Sandbox IDE..." : "Initializing Sandbox IDE..."}</span>
          </div>
        )}
      </main>
    </div>
  );
}
