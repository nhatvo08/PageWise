"use client";

import React, { useState } from "react";
import {
  Globe,
  Link2,
  Pencil,
  RotateCcw,
  Slash,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  BUILTIN_SLASH_COMMAND_META,
  normalizeSlashCommandTrigger,
  type BuiltInSlashCommandMeta,
  type ChatCustomSlashCommand,
} from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";

export interface ChatWorkflowsSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  builtinCommands?: readonly BuiltInSlashCommandMeta[];
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatWorkflowsSettingsSection({
  appSettings,
  locale,
  builtinCommands = BUILTIN_SLASH_COMMAND_META,
  onUpdate,
}: ChatWorkflowsSettingsSectionProps) {
  const isVi = locale === "vi";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBuiltInId, setEditingBuiltInId] = useState<string | null>(null);
  const [command, setCommand] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [promptTemplate, setPromptTemplate] = useState("");
  const [skillSlug, setSkillSlug] = useState("");
  const [enableWeb, setEnableWeb] = useState(false);
  const [enableUrl, setEnableUrl] = useState(false);
  const [enableCode, setEnableCode] = useState(false);
  const [enableWorkspace, setEnableWorkspace] = useState(false);

  const customCommands = appSettings.chatCustomSlashCommands;
  const overridesByBuiltIn = new Map(
    customCommands
      .filter((c) => Boolean(c.overridesBuiltInId))
      .map((c) => [c.overridesBuiltInId!, c])
  );
  const pureCustomCommands = customCommands.filter((c) => !c.overridesBuiltInId);
  const disabledIds = new Set(appSettings.chatDisabledSlashCommands);

  const resetForm = () => {
    setEditingId(null);
    setEditingBuiltInId(null);
    setCommand("");
    setLabel("");
    setDescription("");
    setPromptTemplate("");
    setSkillSlug("");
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
      id:
        editingId ||
        (editingBuiltInId
          ? `override-${editingBuiltInId}`
          : `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      command: normalized,
      label: label.trim() || normalized,
      description: description.trim(),
      promptTemplate: tpl,
      ...(editingBuiltInId ? { overridesBuiltInId: editingBuiltInId } : {}),
      ...(skillSlug.trim() ? { skillSlug: skillSlug.trim().replace(/^\/+/, "") } : {}),
      runtimePatch,
    };

    const existingIdx = customCommands.findIndex((c) => c.id === item.id);
    const next =
      existingIdx >= 0
        ? customCommands.map((c) => (c.id === item.id ? item : c))
        : [item, ...customCommands];
    onUpdate({ chatCustomSlashCommands: next }, { immediate: true });
    resetForm();
  };

  const handleEdit = (c: ChatCustomSlashCommand) => {
    setEditingId(c.id);
    setEditingBuiltInId(c.overridesBuiltInId ?? null);
    setCommand(c.command);
    setLabel(c.label);
    setDescription(c.description);
    setPromptTemplate(c.promptTemplate);
    setSkillSlug(c.skillSlug ?? "");
    setEnableWeb(Boolean(c.runtimePatch?.webSearch));
    setEnableUrl(Boolean(c.runtimePatch?.urlContext));
    setEnableCode(Boolean(c.runtimePatch?.codeExecution));
    setEnableWorkspace(Boolean(c.runtimePatch?.workspaceTools));
  };

  const handleEditBuiltIn = (cmd: BuiltInSlashCommandMeta) => {
    const existing = overridesByBuiltIn.get(cmd.id);
    if (existing) {
      handleEdit(existing);
      return;
    }
    setEditingId(`override-${cmd.id}`);
    setEditingBuiltInId(cmd.id);
    setCommand(cmd.command);
    setLabel(isVi ? cmd.labelVi : cmd.labelEn);
    setDescription(isVi ? cmd.descVi : cmd.descEn);
    setPromptTemplate(
      isVi
        ? `${cmd.descVi}.\n\nYêu cầu của người dùng: {{input}}`
        : `${cmd.descEn}.\n\nUser request: {{input}}`
    );
    setSkillSlug("");
    setEnableWeb(cmd.id === "web" || cmd.id === "research");
    setEnableUrl(cmd.id === "research");
    setEnableCode(cmd.id === "analyze");
    setEnableWorkspace(
      ["library", "note", "plan", "research", "analyze", "export", "memory", "skill"].includes(
        cmd.id
      )
    );
  };

  const handleResetBuiltIn = (builtInId: string) => {
    onUpdate(
      {
        chatCustomSlashCommands: customCommands.filter(
          (c) => c.overridesBuiltInId !== builtInId
        ),
      },
      { immediate: true }
    );
    if (editingBuiltInId === builtInId) resetForm();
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
            <input
              value={skillSlug}
              onChange={(e) => setSkillSlug(e.target.value)}
              maxLength={60}
              placeholder={
                isVi
                  ? "Gắn Skill đi kèm (tùy chọn, VD: codebase-reviewer)"
                  : "Attach Skill slug (optional, e.g. codebase-reviewer)"
              }
              className="w-full rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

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

        {pureCustomCommands.length > 0 && (
          <div className="space-y-1.5">
            {pureCustomCommands.map((c) => (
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

      <section className="space-y-2">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi
            ? "Lệnh nhanh mặc định (chỉnh sửa tùy biến hoặc ẩn/hiện trong menu /)"
            : "Built-in Slash Commands (customize, reset, or show/hide in / menu)"}
        </div>
        <div className="space-y-1.5">
          {builtinCommands.map((cmd) => {
            const enabled = !disabledIds.has(cmd.id);
            const override = overridesByBuiltIn.get(cmd.id);
            return (
              <div
                key={cmd.id}
                className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: override ? "var(--accent)" : "var(--border-subtle)",
                  opacity: enabled ? 1 : 0.55,
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono text-xs font-semibold"
                      style={{ color: "var(--accent)" }}
                    >
                      {override?.command || cmd.command}
                    </span>
                    <span className="text-xs font-medium truncate">
                      {override?.label || (isVi ? cmd.labelVi : cmd.labelEn)}
                    </span>
                    {override && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        <span>{isVi ? "Đã tùy chỉnh" : "Customized"}</span>
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[11px] truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {override?.description || (isVi ? cmd.descVi : cmd.descEn)}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditBuiltIn(cmd)}
                    className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-secondary)" }}
                    title={isVi ? "Tùy chỉnh lệnh này" : "Customize this command"}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {override && (
                    <button
                      type="button"
                      onClick={() => handleResetBuiltIn(cmd.id)}
                      className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--accent)" }}
                      title={isVi ? "Khôi phục mặc định" : "Reset to default"}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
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
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
