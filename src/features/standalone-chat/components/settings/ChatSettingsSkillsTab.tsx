"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy, Download, Loader2, Pencil, Plus, RotateCcw, Sparkles, Trash2, Upload, X,
} from "lucide-react";
import type { ChatSkillItem, ChatSkillReference } from "@/features/chat";
import { SkillEditor } from "./SkillEditor";

interface ChatSettingsSkillsTabProps {
  locale: "vi" | "en";
  onSkillsChanged?: () => void;
}

export function ChatSettingsSkillsTab({
  locale,
  onSkillsChanged,
}: ChatSettingsSkillsTabProps) {
  const isVi = locale === "vi";
  const [skills, setSkills] = useState<ChatSkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("custom");
  const [instructions, setInstructions] = useState("");
  const [references, setReferences] = useState<ChatSkillReference[]>([]);
  const [enableWeb, setEnableWeb] = useState(false);
  const [enableUrl, setEnableUrl] = useState(false);
  const [enableCode, setEnableCode] = useState(false);
  const [enableWorkspace, setEnableWorkspace] = useState(true);

  const loadSkills = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/skills?includeDisabled=1");
      if (!res.ok) return;
      const data = (await res.json()) as { skills?: ChatSkillItem[] };
      setSkills(Array.isArray(data.skills) ? data.skills : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  const resetEditor = () => {
    setEditingId(null);
    setEditorOpen(false);
    setName("");
    setSlug("");
    setDescription("");
    setCategory("custom");
    setInstructions("");
    setReferences([]);
    setEnableWeb(false);
    setEnableUrl(false);
    setEnableCode(false);
    setEnableWorkspace(true);
  };

  const openCreate = () => {
    resetEditor();
    setEditorOpen(true);
  };

  const openEdit = (s: ChatSkillItem) => {
    setEditingId(s.id);
    setName(s.name);
    setSlug(s.slug);
    setDescription(s.description);
    setCategory(s.category);
    setInstructions(s.instructionsMarkdown);
    setReferences(s.references);
    setEnableWeb(Boolean(s.toolPresets.webSearch));
    setEnableUrl(Boolean(s.toolPresets.urlContext));
    setEnableCode(Boolean(s.toolPresets.codeExecution));
    setEnableWorkspace(Boolean(s.toolPresets.workspaceTools));
    setEditorOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        name: name.trim(),
        slug: slug.trim() || undefined,
        description: description.trim(),
        category: category.trim() || "custom",
        instructionsMarkdown: instructions,
        references: references.filter((r) => r.path.trim()),
        toolPresets: {
          webSearch: enableWeb,
          urlContext: enableUrl,
          codeExecution: enableCode,
          workspaceTools: enableWorkspace,
        },
      };
      const res = await fetch("/api/chat/skills", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice(err.error || "Failed to save skill");
        return;
      }
      resetEditor();
      await loadSkills();
      onSkillsChanged?.();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (s: ChatSkillItem) => {
    await fetch("/api/chat/skills", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, enabled: !s.enabled }),
    });
    await loadSkills();
    onSkillsChanged?.();
  };

  const handleDuplicate = async (s: ChatSkillItem) => {
    await fetch("/api/chat/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate", sourceId: s.id }),
    });
    await loadSkills();
    onSkillsChanged?.();
  };

  const handleReset = async (s: ChatSkillItem) => {
    await fetch("/api/chat/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", sourceId: s.id }),
    });
    await loadSkills();
    onSkillsChanged?.();
  };

  const handleDelete = async (s: ChatSkillItem) => {
    await fetch(`/api/chat/skills?id=${encodeURIComponent(s.id)}`, {
      method: "DELETE",
    });
    if (editingId === s.id) resetEditor();
    await loadSkills();
    onSkillsChanged?.();
  };

  const handleImportFile = async (file: File) => {
    setSaving(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/chat/skills/import", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        skill?: ChatSkillItem;
        error?: string;
      };
      if (!res.ok) {
        setNotice(data.error || "Import failed");
        return;
      }
      setNotice(
        isVi
          ? `Đã nhập Skill: ${data.skill?.name || file.name}`
          : `Imported Skill: ${data.skill?.name || file.name}`
      );
      await loadSkills();
      onSkillsChanged?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? `Kỹ năng AI · Skills (${skills.length})` : `AI Skills (${skills.length})`}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          >
            <Upload className="h-3 w-3" />
            <span>{isVi ? "Nhập SKILL.md / ZIP" : "Import .md / .zip"}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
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

      {notice && (
        <div
          className="flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {editorOpen && (
        <SkillEditor {...{
          editingId, isVi, resetEditor, name, setName, slug, setSlug, description,
          setDescription, instructions, setInstructions, enableWorkspace, setEnableWorkspace,
          enableWeb, setEnableWeb, enableUrl, setEnableUrl, enableCode, setEnableCode,
          references, setReferences, saving, handleSave,
        }} />
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-xs" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isVi ? "Đang tải Skills..." : "Loading Skills..."}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {skills.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border p-3 flex flex-col justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: s.enabled ? "var(--border-subtle)" : "var(--border-subtle)",
                opacity: s.enabled ? 1 : 0.6,
              }}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-semibold truncate">{s.name}</span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
                      style={{
                        backgroundColor: s.isCustomized
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        color: s.isCustomized ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {s.isBuiltIn
                        ? s.isCustomized
                          ? isVi
                            ? "Đã tùy chỉnh"
                            : "Customized"
                          : isVi
                            ? "Mặc định"
                            : "Built-in"
                        : isVi
                          ? "Tự tạo"
                          : "Custom"}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    onChange={() => void handleToggle(s)}
                    className="cursor-pointer accent-[var(--accent)]"
                    title={isVi ? "Bật / Tắt Skill" : "Toggle Skill"}
                  />
                </div>
                <div className="font-mono text-[10.5px]" style={{ color: "var(--accent)" }}>
                  /{s.slug}
                  {s.references.length > 0 && (
                    <span className="ml-2" style={{ color: "var(--text-muted)" }}>
                      · {s.references.length} ref(s)
                    </span>
                  )}
                </div>
                {s.description && (
                  <p className="text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                    {s.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                    title={isVi ? "Chỉnh sửa Skill" : "Edit Skill"}
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{isVi ? "Sửa" : "Edit"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicate(s)}
                    className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-secondary)]"
                    title={isVi ? "Nhân bản" : "Duplicate"}
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  {s.isBuiltIn && s.isCustomized && (
                    <button
                      type="button"
                      onClick={() => void handleReset(s)}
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
                    href={`/api/chat/skills/${encodeURIComponent(s.id)}/export?format=${s.references.length > 0 ? "zip" : "md"}`}
                    className="p-1 rounded-lg hover:bg-[var(--bg-secondary)]"
                    title={isVi ? "Xuất SKILL.md / ZIP" : "Export SKILL.md / ZIP"}
                  >
                    <Download className="h-3 w-3" />
                  </a>
                  {!s.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(s)}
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
          ))}
        </div>
      )}
    </div>
  );
}
