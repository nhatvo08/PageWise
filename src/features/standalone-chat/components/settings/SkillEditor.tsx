"use client";

import React from "react";
import { FilePlus2, Globe, Link2, Loader2, Terminal, Trash2, Wrench, X } from "lucide-react";
import type { ChatSkillReference } from "@/features/chat";

interface SkillEditorProps {
  editingId: string | null;
  isVi: boolean;
  resetEditor: () => void;
  name: string;
  setName: React.Dispatch<React.SetStateAction<string>>;
  slug: string;
  setSlug: React.Dispatch<React.SetStateAction<string>>;
  description: string;
  setDescription: React.Dispatch<React.SetStateAction<string>>;
  instructions: string;
  setInstructions: React.Dispatch<React.SetStateAction<string>>;
  enableWorkspace: boolean;
  setEnableWorkspace: React.Dispatch<React.SetStateAction<boolean>>;
  enableWeb: boolean;
  setEnableWeb: React.Dispatch<React.SetStateAction<boolean>>;
  enableUrl: boolean;
  setEnableUrl: React.Dispatch<React.SetStateAction<boolean>>;
  enableCode: boolean;
  setEnableCode: React.Dispatch<React.SetStateAction<boolean>>;
  references: ChatSkillReference[];
  setReferences: React.Dispatch<React.SetStateAction<ChatSkillReference[]>>;
  saving: boolean;
  handleSave: () => Promise<void>;
}

export function SkillEditor({
  editingId, isVi, resetEditor, name, setName, slug, setSlug, description, setDescription,
  instructions, setInstructions, enableWorkspace, setEnableWorkspace, enableWeb, setEnableWeb,
  enableUrl, setEnableUrl, enableCode, setEnableCode, references, setReferences, saving,
  handleSave,
}: SkillEditorProps) {
  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">
          {editingId
            ? isVi
              ? "Chỉnh sửa Skill"
              : "Edit Skill"
            : isVi
              ? "Tạo Skill mới"
              : "Create New Skill"}
        </span>
        <button type="button" onClick={resetEditor} className="cursor-pointer opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isVi ? "Tên Skill (VD: Chuyên gia SQL)" : "Skill Name"}
          className="rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder={isVi ? "Slug gọi nhanh (VD: sql-expert)" : "Trigger slug (e.g. sql-expert)"}
          className="rounded-xl border px-3 py-1.5 font-mono text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
      </div>

      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={
          isVi
            ? "Mô tả khi nào AI nên tự kích hoạt Skill này..."
            : "Describe when AI should automatically activate this Skill..."
        }
        className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />

      <textarea
        rows={7}
        value={instructions}
        onChange={(e) => setInstructions(e.target.value)}
        placeholder={
          isVi
            ? "Nội dung hướng dẫn quy trình chuẩn SKILL.md (Markdown)..."
            : "Full SKILL.md workflow instructions (Markdown)..."
        }
        className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span style={{ color: "var(--text-muted)" }}>
          {isVi ? "Công cụ đi kèm:" : "Tool presets:"}
        </span>
        {[
          { key: "ws", label: "Workspace", active: enableWorkspace, set: setEnableWorkspace, icon: <Wrench className="h-3 w-3" /> },
          { key: "web", label: "Web", active: enableWeb, set: setEnableWeb, icon: <Globe className="h-3 w-3" /> },
          { key: "url", label: "URL", active: enableUrl, set: setEnableUrl, icon: <Link2 className="h-3 w-3" /> },
          { key: "code", label: "Sandbox", active: enableCode, set: setEnableCode, icon: <Terminal className="h-3 w-3" /> },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => t.set(!t.active)}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 cursor-pointer"
            style={{
              backgroundColor: t.active ? "var(--accent-soft)" : "var(--bg-secondary)",
              borderColor: t.active ? "var(--accent)" : "var(--border-subtle)",
              color: t.active ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? `Tài liệu tham chiếu / Templates (${references.length})`
              : `Bundled References / Templates (${references.length})`}
          </span>
          <button
            type="button"
            onClick={() =>
              setReferences((prev) => [
                ...prev,
                { path: `references/template-${prev.length + 1}.md`, content: "" },
              ])
            }
            className="inline-flex items-center gap-1 text-[11px] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <FilePlus2 className="h-3 w-3" />
            <span>{isVi ? "Thêm tệp tham chiếu" : "Add reference"}</span>
          </button>
        </div>
        {references.map((ref, idx) => (
          <div
            key={idx}
            className="rounded-xl border p-2 space-y-1.5"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
          >
            <div className="flex items-center gap-2">
              <input
                value={ref.path}
                onChange={(e) =>
                  setReferences((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, path: e.target.value } : r))
                  )
                }
                className="flex-1 rounded-lg border px-2 py-1 font-mono text-[11px] outline-none"
                style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
              />
              <button
                type="button"
                onClick={() => setReferences((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1 cursor-pointer opacity-70 hover:opacity-100"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <textarea
              rows={3}
              value={ref.content}
              onChange={(e) =>
                setReferences((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, content: e.target.value } : r))
                )
              }
              className="w-full rounded-lg border px-2 py-1 font-mono text-[11px] outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={resetEditor}
          className="rounded-xl border px-3 py-1.5 text-xs cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {isVi ? "Hủy" : "Cancel"}
        </button>
        <button
          type="button"
          disabled={saving || !name.trim()}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving && <Loader2 className="h-3 w-3 animate-spin" />}
          <span>{isVi ? "Lưu Skill" : "Save Skill"}</span>
        </button>
      </div>
    </div>
  );
}
