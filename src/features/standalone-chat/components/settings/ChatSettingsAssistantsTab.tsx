"use client";

import React from "react";
import { Bot, Check, Copy, Folder, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import type { AppSettingsValues } from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";

interface ChatSettingsAssistantsTabProps {
  appSettings: AppSettingsValues;
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  activeAssistantId?: string;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onSelectAssistant?: (id: string) => void;
  onCreateAssistant: () => void;
  onEditAssistant: (assistant: ChatAssistantItem) => void;
  onDuplicateAssistant: (assistant: ChatAssistantItem) => Promise<void>;
  onDeleteAssistant: (id: string) => Promise<void>;
  onCreateProject: () => void;
  onEditProject: (project: ChatProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
}

function ProjectsManagerSection({
  isVi,
  projects,
  onCreateProject,
  onEditProject,
  onDeleteProject,
}: {
  isVi: boolean;
  projects: ChatProjectItem[];
  onCreateProject: () => void;
  onEditProject: (project: ChatProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Folder className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? `Dự án (${projects.length})` : `Projects (${projects.length})`}
          </span>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
        >
          <Plus className="h-3 w-3" />
          <span>{isVi ? "Tạo Dự án" : "New Project"}</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Chưa có dự án nào. Tạo dự án để gom nhóm hội thoại kèm System Prompt và tài liệu ghim riêng."
            : "No projects yet. Create one to group chats with shared instructions and pinned references."}
        </p>
      ) : (
        <div className="space-y-1.5">
          {projects.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Folder
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: p.color || "var(--accent)" }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{p.name}</div>
                  <div
                    className="text-[10.5px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {p.sessionCount ?? 0} {isVi ? "hội thoại" : "chats"}
                    {p.pinnedRefs.length > 0
                      ? ` · ${p.pinnedRefs.length} ${isVi ? "tài liệu ghim" : "pinned refs"}`
                      : ""}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onEditProject(p)}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteProject(p.id)}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ChatSettingsAssistantsTab({
  appSettings,
  assistants,
  projects,
  activeAssistantId,
  locale,
  onUpdateSettings,
  onSelectAssistant,
  onCreateAssistant,
  onEditAssistant,
  onDuplicateAssistant,
  onDeleteAssistant,
  onCreateProject,
  onEditProject,
  onDeleteProject,
}: ChatSettingsAssistantsTabProps) {
  const isVi = locale === "vi";

  return (
    <div className="space-y-6">
      {/* Assistants Manager */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {isVi
                ? `Trợ lý AI (${assistants.length})`
                : `AI Assistants (${assistants.length})`}
            </span>
          </div>
          <button
            type="button"
            onClick={onCreateAssistant}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3 w-3" />
            <span>{isVi ? "Tạo Trợ lý mới" : "New Assistant"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {assistants.map((a) => {
            const isDefault = appSettings.chatDefaultAssistantId === a.id;
            const isActive = activeAssistantId === a.id;
            return (
              <div
                key={a.id}
                className="rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: isActive || isDefault ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="text-xs font-semibold truncate">{a.name}</span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {a.isBuiltIn
                        ? isVi ? "Mặc định" : "Built-in"
                        : isVi ? "Tùy chỉnh" : "Custom"}
                    </span>
                    {isActive && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        <Check className="h-2.5 w-2.5" />
                        <span>{isVi ? "Đang dùng" : "Active"}</span>
                      </span>
                    )}
                  </div>
                  {a.description && (
                    <p
                      className="mt-1 text-[11px] line-clamp-2"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="flex items-center gap-1">
                    {onSelectAssistant && !isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectAssistant(a.id)}
                        className="rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {isVi ? "Dùng phiên này" : "Use now"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings(
                          { chatDefaultAssistantId: a.id },
                          { immediate: true }
                        )
                      }
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: isDefault
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        color: isDefault ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {isDefault
                        ? isVi ? "✓ Mặc định" : "✓ Default"
                        : isVi ? "Đặt mặc định" : "Set default"}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void onDuplicateAssistant(a)}
                      className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--text-secondary)" }}
                      title={isVi ? "Nhân bản thành trợ lý tùy chỉnh" : "Duplicate"}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {!a.isBuiltIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditAssistant(a)}
                          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                          style={{ color: "var(--text-secondary)" }}
                          title={isVi ? "Chỉnh sửa" : "Edit"}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteAssistant(a.id)}
                          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                          style={{ color: "var(--danger)" }}
                          title={isVi ? "Xóa" : "Delete"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <ProjectsManagerSection
        isVi={isVi}
        projects={projects}
        onCreateProject={onCreateProject}
        onEditProject={onEditProject}
        onDeleteProject={onDeleteProject}
      />
    </div>
  );
}
