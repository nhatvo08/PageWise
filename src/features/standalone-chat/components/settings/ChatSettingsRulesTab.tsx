"use client";

import React, { useState } from "react";
import {
  Bot,
  Copy,
  Folder,
  Pencil,
  Plus,
  Shield,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  STARTER_CHAT_RULES,
  type AppSettingsValues,
  type ChatCustomRule,
} from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import { ChatMemorySection } from "./ChatMemorySection";

interface ChatSettingsRulesTabProps {
  appSettings: AppSettingsValues;
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onCreateAssistant: () => void;
  onEditAssistant: (assistant: ChatAssistantItem) => void;
  onDuplicateAssistant: (assistant: ChatAssistantItem) => Promise<void>;
  onDeleteAssistant: (id: string) => Promise<void>;
  onCreateProject: () => void;
  onEditProject: (project: ChatProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
}

export function ChatSettingsRulesTab({
  appSettings,
  assistants,
  projects,
  locale,
  onUpdateSettings,
  onCreateAssistant,
  onEditAssistant,
  onDuplicateAssistant,
  onDeleteAssistant,
  onCreateProject,
  onEditProject,
  onDeleteProject,
}: ChatSettingsRulesTabProps) {
  const isVi = locale === "vi";
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleContent, setRuleContent] = useState("");
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  const rules = appSettings.chatCustomRules;

  const saveRule = () => {
    const content = ruleContent.trim();
    if (!content) return;
    const title = ruleTitle.trim() || content.slice(0, 48);
    const now = Date.now();
    const next: ChatCustomRule[] = editingRuleId
      ? rules.map((r) =>
          r.id === editingRuleId ? { ...r, title, content, updatedAt: now } : r
        )
      : [
          {
            id: `rule-${now}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            content,
            enabled: true,
            updatedAt: now,
          },
          ...rules,
        ];
    onUpdateSettings({ chatCustomRules: next }, { immediate: true });
    setRuleTitle("");
    setRuleContent("");
    setEditingRuleId(null);
  };

  const addStarterRule = (tpl: (typeof STARTER_CHAT_RULES)[number]) => {
    const title = isVi ? tpl.titleVi : tpl.titleEn;
    const content = isVi ? tpl.contentVi : tpl.contentEn;
    if (rules.some((r) => r.content === content)) return;
    const next: ChatCustomRule[] = [
      {
        id: `rule-${Date.now()}-${tpl.id}`,
        title,
        content,
        enabled: true,
        updatedAt: Date.now(),
      },
      ...rules,
    ];
    onUpdateSettings({ chatCustomRules: next }, { immediate: true });
  };

  const toggleRule = (id: string) => {
    onUpdateSettings(
      {
        chatCustomRules: rules.map((r) =>
          r.id === id ? { ...r, enabled: !r.enabled } : r
        ),
      },
      { immediate: true }
    );
  };

  const deleteRule = (id: string) => {
    onUpdateSettings(
      { chatCustomRules: rules.filter((r) => r.id !== id) },
      { immediate: true }
    );
    if (editingRuleId === id) {
      setEditingRuleId(null);
      setRuleTitle("");
      setRuleContent("");
    }
  };

  return (
    <div className="space-y-6">
      {/* Global System Prompt */}
      <section className="space-y-2">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Chỉ dẫn toàn cục (Global System Prompt)" : "Global System Prompt"}
        </div>
        <textarea
          rows={3}
          maxLength={4000}
          value={appSettings.chatGlobalSystemPrompt}
          onChange={(e) =>
            onUpdateSettings({ chatGlobalSystemPrompt: e.target.value })
          }
          placeholder={
            isVi
              ? "Áp dụng cho mọi cuộc trò chuyện AI ngoài (đồng bộ 2 chiều với /settings)..."
              : "Applied to all standalone AI chats (2-way synced with /settings)..."
          }
          className="w-full rounded-2xl border px-3.5 py-2.5 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </section>

      <ChatMemorySection
        appSettings={appSettings}
        locale={locale}
        onUpdateSettings={onUpdateSettings}
      />

      {/* Antigravity-Style Custom Rules */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {isVi
                ? `Quy tắc tùy chỉnh (${rules.filter((r) => r.enabled).length}/${rules.length} đang bật)`
                : `Custom Rules (${rules.filter((r) => r.enabled).length}/${rules.length} active)`}
            </span>
          </div>
        </div>

        {/* Starter Rule Chips */}
        <div className="flex flex-wrap gap-1.5">
          {STARTER_CHAT_RULES.map((tpl) => {
            const label = isVi ? tpl.titleVi : tpl.titleEn;
            const content = isVi ? tpl.contentVi : tpl.contentEn;
            const exists = rules.some((r) => r.content === content);
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={exists}
                onClick={() => addStarterRule(tpl)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  exists
                    ? "opacity-45 cursor-default"
                    : "cursor-pointer hover:bg-[var(--bg-secondary)]"
                }`}
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Plus className="h-3 w-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Add / Edit Rule Form */}
        <div
          className="rounded-2xl border p-3 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <input
            value={ruleTitle}
            onChange={(e) => setRuleTitle(e.target.value)}
            maxLength={120}
            placeholder={
              isVi ? "Tên quy tắc (VD: Văn phong báo cáo)" : "Rule title (e.g. Executive tone)"
            }
            className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <textarea
            rows={2}
            maxLength={2000}
            value={ruleContent}
            onChange={(e) => setRuleContent(e.target.value)}
            placeholder={
              isVi
                ? "Nội dung quy tắc sẽ tự động chèn vào System Prompt khi bật..."
                : "Rule instructions automatically injected into System Prompt when enabled..."
            }
            className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none resize-y"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <div className="flex items-center justify-end gap-2">
            {editingRuleId && (
              <button
                type="button"
                onClick={() => {
                  setEditingRuleId(null);
                  setRuleTitle("");
                  setRuleContent("");
                }}
                className="rounded-full px-3 py-1 text-xs cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
            )}
            <button
              type="button"
              disabled={!ruleContent.trim()}
              onClick={saveRule}
              className="rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {editingRuleId
                ? isVi
                  ? "Cập nhật quy tắc"
                  : "Update rule"
                : isVi
                  ? "Thêm quy tắc"
                  : "Add rule"}
            </button>
          </div>
        </div>

        {/* Rules List */}
        {rules.length > 0 && (
          <div className="space-y-1.5">
            {rules.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border px-3 py-2.5 flex items-start justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: r.enabled
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  opacity: r.enabled ? 1 : 0.65,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{r.title}</div>
                  <div
                    className="mt-0.5 text-[11px] line-clamp-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {r.content}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleRule(r.id)}
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: r.enabled
                        ? "var(--accent-soft)"
                        : "var(--bg-secondary)",
                      color: r.enabled ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {r.enabled ? "ON" : "OFF"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRuleId(r.id);
                      setRuleTitle(r.title);
                      setRuleContent(r.content);
                    }}
                    className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRule(r.id)}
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

      {/* Assistants Manager */}
      <section className="space-y-2.5">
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
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}
          >
            <Plus className="h-3 w-3" />
            <span>{isVi ? "Tạo Trợ lý" : "New Assistant"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {assistants.map((a) => {
            const isDefault = appSettings.chatDefaultAssistantId === a.id;
            return (
              <div
                key={a.id}
                className="rounded-2xl border p-3 flex flex-col justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: isDefault
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="text-xs font-semibold truncate">
                      {a.name}
                    </span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {a.isBuiltIn
                        ? isVi
                          ? "Mặc định"
                          : "Built-in"
                        : isVi
                          ? "Tùy chỉnh"
                          : "Custom"}
                    </span>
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

                <div className="flex items-center justify-between gap-1 pt-1">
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
                      ? isVi
                        ? "✓ Mặc định"
                        : "✓ Default"
                      : isVi
                        ? "Đặt mặc định"
                        : "Set default"}
                  </button>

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

      {/* Projects Manager */}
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
                className="rounded-2xl border px-3 py-2 flex items-center justify-between gap-2"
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
    </div>
  );
}
