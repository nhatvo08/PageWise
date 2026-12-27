"use client";

import React from "react";
import {
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { ChatSkillItem } from "@/features/chat";

export function SkillsHeaderBar({
  isVi,
  count,
  onImportClick,
  onCreateClick,
}: {
  isVi: boolean;
  count: number;
  onImportClick: () => void;
  onCreateClick: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? `Kỹ năng AI · Skills (${count})` : `AI Skills (${count})`}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onImportClick}
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Upload className="h-3 w-3" />
          <span>{isVi ? "Nhập SKILL.md / ZIP" : "Import .md / .zip"}</span>
        </button>
        <button
          type="button"
          onClick={onCreateClick}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Plus className="h-3 w-3" />
          <span>{isVi ? "Tạo Skill mới" : "New Skill"}</span>
        </button>
      </div>
    </div>
  );
}

function getSkillBadgeLabel(s: ChatSkillItem, isVi: boolean): string {
  if (!s.isBuiltIn) return isVi ? "Tự tạo" : "Custom";
  if (s.isCustomized) return isVi ? "Đã tùy chỉnh" : "Customized";
  return isVi ? "Mặc định" : "Built-in";
}

export function SkillItemCard({
  skill,
  isVi,
  onToggle,
  onEdit,
  onDuplicate,
  onReset,
  onDelete,
}: {
  skill: ChatSkillItem;
  isVi: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="rounded-2xl border p-3 flex flex-col justify-between gap-2"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
        opacity: skill.enabled ? 1 : 0.6,
      }}
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold truncate">{skill.name}</span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
              style={{
                backgroundColor: skill.isCustomized
                  ? "var(--accent-soft)"
                  : "var(--bg-secondary)",
                color: skill.isCustomized ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {getSkillBadgeLabel(skill, isVi)}
            </span>
          </div>
          <input
            type="checkbox"
            checked={skill.enabled}
            onChange={onToggle}
            className="cursor-pointer accent-[var(--accent)]"
            title={isVi ? "Bật / Tắt Skill" : "Toggle Skill"}
          />
        </div>
        <div className="font-mono text-[10.5px]" style={{ color: "var(--accent)" }}>
          /{skill.slug}
          {skill.references.length > 0 && (
            <span className="ml-2" style={{ color: "var(--text-muted)" }}>
              · {skill.references.length} ref(s)
            </span>
          )}
        </div>
        {skill.description && (
          <p
            className="text-[11px] line-clamp-2"
            style={{ color: "var(--text-muted)" }}
          >
            {skill.description}
          </p>
        )}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
            title={isVi ? "Chỉnh sửa Skill" : "Edit Skill"}
          >
            <Pencil className="h-3 w-3" />
            <span>{isVi ? "Sửa" : "Edit"}</span>
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-secondary)]"
            title={isVi ? "Nhân bản" : "Duplicate"}
          >
            <Copy className="h-3 w-3" />
          </button>
          {skill.isBuiltIn && skill.isCustomized && (
            <button
              type="button"
              onClick={onReset}
              className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--accent)" }}
              title={isVi ? "Khôi phục mặc định" : "Reset to default"}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <a
            href={`/api/chat/skills/${encodeURIComponent(skill.id)}/export?format=${skill.references.length > 0 ? "zip" : "md"}`}
            className="p-1 rounded-lg hover:bg-[var(--bg-secondary)]"
            title={isVi ? "Xuất SKILL.md / ZIP" : "Export SKILL.md / ZIP"}
          >
            <Download className="h-3 w-3" />
          </a>
          {!skill.isBuiltIn && (
            <button
              type="button"
              onClick={onDelete}
              className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--danger)" }}
              title={isVi ? "Xóa Skill" : "Delete Skill"}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
