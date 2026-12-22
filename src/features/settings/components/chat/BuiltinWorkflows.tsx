"use client";

import { Pencil, RotateCcw, Sparkles } from "lucide-react";
import { type BuiltInSlashCommandMeta, type ChatCustomSlashCommand } from "../../chat-settings-types";

interface BuiltinWorkflowsProps {
  isVi: boolean;
  builtinCommands: readonly BuiltInSlashCommandMeta[];
  disabledIds: Set<string>;
  overridesByBuiltIn: Map<string, ChatCustomSlashCommand>;
  handleEditBuiltIn: (cmd: BuiltInSlashCommandMeta) => void;
  handleResetBuiltIn: (builtInId: string) => void;
  toggleBuiltIn: (id: string) => void;
}

export function BuiltinWorkflows({
  isVi, builtinCommands, disabledIds, overridesByBuiltIn, handleEditBuiltIn,
  handleResetBuiltIn, toggleBuiltIn,
}: BuiltinWorkflowsProps) {
  return (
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
  );
}
