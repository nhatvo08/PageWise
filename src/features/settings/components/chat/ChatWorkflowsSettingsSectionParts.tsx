"use client";

import { Globe, Link2, Pencil, Terminal, Trash2, Wrench } from "lucide-react";
import {
  normalizeSlashCommandTrigger,
  type ChatCustomSlashCommand,
} from "../../chat-settings-types";

export interface WorkflowFormValues {
  command: string;
  label: string;
  description: string;
  promptTemplate: string;
  skillSlug: string;
  enableWeb: boolean;
  enableUrl: boolean;
  enableCode: boolean;
  enableWorkspace: boolean;
}

export const INITIAL_WORKFLOW_FORM: WorkflowFormValues = {
  command: "",
  label: "",
  description: "",
  promptTemplate: "",
  skillSlug: "",
  enableWeb: false,
  enableUrl: false,
  enableCode: false,
  enableWorkspace: false,
};

export function WorkflowFormCard({
  isVi,
  editingId,
  form,
  onChange,
  onReset,
  onSave,
}: {
  isVi: boolean;
  editingId: string | null;
  form: WorkflowFormValues;
  onChange: (patch: Partial<WorkflowFormValues>) => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const toolToggles = [
    { key: "web", label: "Web", icon: <Globe className="h-3 w-3" />, checked: form.enableWeb, toggle: () => onChange({ enableWeb: !form.enableWeb }) },
    { key: "url", label: "URL", icon: <Link2 className="h-3 w-3" />, checked: form.enableUrl, toggle: () => onChange({ enableUrl: !form.enableUrl }) },
    { key: "code", label: "Code", icon: <Terminal className="h-3 w-3" />, checked: form.enableCode, toggle: () => onChange({ enableCode: !form.enableCode }) },
    { key: "ws", label: isVi ? "Thư viện" : "Workspace", icon: <Wrench className="h-3 w-3" />, checked: form.enableWorkspace, toggle: () => onChange({ enableWorkspace: !form.enableWorkspace }) },
  ];

  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          value={form.command}
          onChange={(e) => onChange({ command: e.target.value })}
          maxLength={28}
          placeholder={isVi ? "Lệnh (VD: /review)" : "Trigger (e.g. /review)"}
          className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <input
          value={form.label}
          onChange={(e) => onChange({ label: e.target.value })}
          maxLength={80}
          placeholder={isVi ? "Tên hiển thị" : "Display label"}
          className="rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          value={form.description}
          onChange={(e) => onChange({ description: e.target.value })}
          maxLength={200}
          placeholder={isVi ? "Mô tả ngắn hiển thị trong menu /" : "Short description in / menu"}
          className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <input
          value={form.skillSlug}
          onChange={(e) => onChange({ skillSlug: e.target.value })}
          maxLength={60}
          placeholder={
            isVi
              ? "Gắn Skill đi kèm (tùy chọn, VD: codebase-reviewer)"
              : "Attach Skill slug (optional, e.g. codebase-reviewer)"
          }
          className="w-full rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
      </div>

      <textarea
        rows={3}
        maxLength={3000}
        value={form.promptTemplate}
        onChange={(e) => onChange({ promptTemplate: e.target.value })}
        placeholder={
          isVi
            ? "Mẫu prompt... Dùng {{input}} để chèn nội dung bạn gõ sau lệnh (VD: Hãy review kỹ đoạn sau và chỉ ra 3 điểm cần sửa:\n{{input}})"
            : "Prompt template... Use {{input}} for text typed after the command (e.g. Review this carefully and list 3 improvements:\n{{input}})"
        }
        className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-y"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />

      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
        <span style={{ color: "var(--text-muted)" }}>{isVi ? "Tự bật công cụ:" : "Auto-enable tools:"}</span>
        {toolToggles.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={t.toggle}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: t.checked ? "var(--accent-soft)" : "var(--bg-secondary)",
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
            onClick={onReset}
            className="rounded-full px-3 py-1 text-xs cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Hủy" : "Cancel"}
          </button>
        )}
        <button
          type="button"
          disabled={!normalizeSlashCommandTrigger(form.command) || !form.promptTemplate.trim()}
          onClick={onSave}
          className="rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          {editingId ? (isVi ? "Cập nhật lệnh" : "Update command") : isVi ? "Thêm lệnh /" : "Add / command"}
        </button>
      </div>
    </div>
  );
}

export function CustomWorkflowList({
  commands,
  onEdit,
  onDelete,
}: {
  commands: ChatCustomSlashCommand[];
  onEdit: (cmd: ChatCustomSlashCommand) => void;
  onDelete: (id: string) => void;
}) {
  if (commands.length === 0) return null;
  return (
    <div className="space-y-1.5">
      {commands.map((c) => (
        <div
          key={c.id}
          className="rounded-2xl border px-3.5 py-2.5 flex items-start justify-between gap-3"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold" style={{ color: "var(--accent)" }}>
                {c.command}
              </span>
              <span className="text-xs font-medium truncate">{c.label}</span>
            </div>
            <p className="mt-0.5 text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
              {c.description || c.promptTemplate}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(c)}
              className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(c.id)}
              className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
