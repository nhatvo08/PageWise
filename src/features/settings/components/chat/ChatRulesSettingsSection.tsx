"use client";

import React, { useState } from "react";
import { Pencil, Plus, Shield, Trash2 } from "lucide-react";
import {
  STARTER_CHAT_RULES,
  type ChatCustomRule,
} from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";
import { ChatMemorySettingsSection } from "./ChatMemorySettingsSection";

export interface ChatRulesSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatRulesSettingsSection({
  appSettings,
  locale,
  onUpdateSettings,
}: ChatRulesSettingsSectionProps) {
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

      <ChatMemorySettingsSection
        appSettings={appSettings}
        locale={locale}
        onUpdateSettings={onUpdateSettings}
      />

      {/* Custom Rules */}
      <section className="space-y-2.5">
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
    </div>
  );
}
