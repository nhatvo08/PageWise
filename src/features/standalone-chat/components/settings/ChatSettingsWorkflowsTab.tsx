"use client";

import React, { useState } from "react";
import {
  Globe,
  Link2,
  Pencil,
  Slash,
  Terminal,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  normalizeSlashCommandTrigger,
  type AppSettingsValues,
  type ChatCustomSlashCommand,
} from "@/features/settings";
import { STANDALONE_SLASH_COMMANDS } from "../../presets";

interface ChatSettingsWorkflowsTabProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatSettingsWorkflowsTab({
  appSettings,
  locale,
  onUpdate,
}: ChatSettingsWorkflowsTabProps) {
  const isVi = locale === "vi";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [command, setCommand] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [promptTemplate, setPromptTemplate] = useState("");
  const [enableWeb, setEnableWeb] = useState(false);
  const [enableUrl, setEnableUrl] = useState(false);
  const [enableCode, setEnableCode] = useState(false);
  const [enableWorkspace, setEnableWorkspace] = useState(false);

  const customCommands = appSettings.chatCustomSlashCommands;
  const disabledIds = new Set(appSettings.chatDisabledSlashCommands);

  const resetForm = () => {
    setEditingId(null);
    setCommand("");
    setLabel("");
    setDescription("");
    setPromptTemplate("");
    setEnableWeb(false);
    setEnableUrl(false);
    setEnableCode(false);
    setEnableWorkspace(false);
  };

  const handleSave = () => {
    const normalized = normalizeSlashCommandTrigger(command);
    const tpl = promptTemplate.trim();
    if (!normalized || !tpl) return;

    const runtimePatch =
      enableWeb || enableUrl || enableCode || enableWorkspace
        ? {
            ...(enableWeb ? { webSearch: true } : {}),
            ...(enableUrl ? { urlContext: true } : {}),
            ...(enableCode ? { codeExecution: true } : {}),
            ...(enableWorkspace ? { workspaceTools: true } : {}),
          }
        : undefined;

    const item: ChatCustomSlashCommand = {
      id: editingId || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      command: normalized,
      label: label.trim() || normalized,
      description: description.trim(),
      promptTemplate: tpl,
      runtimePatch,
    };

    const next = editingId
      ? customCommands.map((c) => (c.id === editingId ? item : c))
      : [item, ...customCommands];
    onUpdate({ chatCustomSlashCommands: next }, { immediate: true });
    resetForm();
  };

  const handleEdit = (c: ChatCustomSlashCommand) => {
    setEditingId(c.id);
    setCommand(c.command);
    setLabel(c.label);
    setDescription(c.description);
    setPromptTemplate(c.promptTemplate);
    setEnableWeb(Boolean(c.runtimePatch?.webSearch));
    setEnableUrl(Boolean(c.runtimePatch?.urlContext));
    setEnableCode(Boolean(c.runtimePatch?.codeExecution));
    setEnableWorkspace(Boolean(c.runtimePatch?.workspaceTools));
  };

  const handleDelete = (id: string) => {
    onUpdate(
      {
        chatCustomSlashCommands: customCommands.filter((c) => c.id !== id),
      },
      { immediate: true }
    );
    if (editingId === id) resetForm();
  };

  const toggleBuiltIn = (id: string) => {
    const next = new Set(appSettings.chatDisabledSlashCommands);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onUpdate(
      { chatDisabledSlashCommands: Array.from(next) },
      { immediate: true }
    );
  };

  return (
    <div className="space-y-6">
      {/* Custom Workflows Form */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Slash className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi
              ? `Lệnh nhanh tùy chỉnh (Custom Workflows · ${customCommands.length})`
              : `Custom Slash Workflows (${customCommands.length})`}
          </span>
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              maxLength={28}
              placeholder={isVi ? "Lệnh (VD: /review)" : "Trigger (e.g. /review)"}
              className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={80}
              placeholder={isVi ? "Tên hiển thị" : "Display label"}
              className="rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={200}
            placeholder={
              isVi ? "Mô tả ngắn hiển thị trong menu /" : "Short description in / menu"
            }
            className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          />

          <div className="space-y-1">
            <textarea
              rows={3}
              maxLength={3000}
              value={promptTemplate}
              onChange={(e) => setPromptTemplate(e.target.value)}
              placeholder={
                isVi
                  ? "Mẫu prompt... Dùng {{input}} để chèn nội dung bạn gõ sau lệnh (VD: Hãy review kỹ đoạn sau và chỉ ra 3 điểm cần sửa:\n{{input}})"
                  : "Prompt template... Use {{input}} for text typed after the command (e.g. Review this carefully and list 3 improvements:\n{{input}})"
              }
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-y"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          {/* Optional auto-enable tools */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
            <span style={{ color: "var(--text-muted)" }}>
              {isVi ? "Tự bật công cụ:" : "Auto-enable tools:"}
            </span>
            {[
              {
                key: "web",
                label: "Web",
                icon: <Globe className="h-3 w-3" />,
                checked: enableWeb,
                toggle: () => setEnableWeb((v) => !v),
              },
              {
                key: "url",
                label: "URL",
                icon: <Link2 className="h-3 w-3" />,
                checked: enableUrl,
                toggle: () => setEnableUrl((v) => !v),
              },
              {
                key: "code",
                label: "Code",
                icon: <Terminal className="h-3 w-3" />,
                checked: enableCode,
                toggle: () => setEnableCode((v) => !v),
              },
              {
                key: "ws",
                label: isVi ? "Thư viện" : "Workspace",
                icon: <Wrench className="h-3 w-3" />,
                checked: enableWorkspace,
                toggle: () => setEnableWorkspace((v) => !v),
              },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={t.toggle}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: t.checked
                    ? "var(--accent-soft)"
                    : "var(--bg-secondary)",
                  color: t.checked ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-full px-3 py-1 text-xs cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
            )}
            <button
              type="button"
              disabled={
                !normalizeSlashCommandTrigger(command) || !promptTemplate.trim()
              }
              onClick={handleSave}
              className="rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {editingId
                ? isVi
                  ? "Cập nhật lệnh"
                  : "Update command"
                : isVi
                  ? "Thêm lệnh /"
                  : "Add / command"}
            </button>
          </div>
        </div>

        {/* Custom commands list */}
        {customCommands.length > 0 && (
          <div className="space-y-1.5">
            {customCommands.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border px-3.5 py-2.5 flex items-start justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono text-xs font-semibold"
                      style={{ color: "var(--accent)" }}
                    >
                      {c.command}
                    </span>
                    <span className="text-xs font-medium truncate">
                      {c.label}
                    </span>
                  </div>
                  <p
                    className="mt-0.5 text-[11px] line-clamp-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {c.description || c.promptTemplate}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(c)}
                    className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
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

      {/* Built-in Slash Commands */}
      <section className="space-y-2">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi
            ? "Lệnh nhanh mặc định (ẩn/hiện trong menu /)"
            : "Built-in Slash Commands (show/hide in / menu)"}
        </div>
        <div className="space-y-1.5">
          {STANDALONE_SLASH_COMMANDS.map((cmd) => {
            const enabled = !disabledIds.has(cmd.id);
            return (
              <div
                key={cmd.id}
                className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  opacity: enabled ? 1 : 0.55,
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono text-xs font-semibold"
                      style={{ color: "var(--accent)" }}
                    >
                      {cmd.command}
                    </span>
                    <span className="text-xs font-medium truncate">
                      {isVi ? cmd.labelVi : cmd.labelEn}
                    </span>
                  </div>
                  <div
                    className="text-[11px] truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {isVi ? cmd.descVi : cmd.descEn}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleBuiltIn(cmd.id)}
                  className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer shrink-0"
                  style={{
                    backgroundColor: enabled
                      ? "var(--accent-soft)"
                      : "var(--bg-secondary)",
                    color: enabled ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {enabled
                    ? isVi
                      ? "Đang hiện"
                      : "Visible"
                    : isVi
                      ? "Đã ẩn"
                      : "Hidden"}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
