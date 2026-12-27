"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import type { ChatSkillItem, ChatSkillReference } from "@/features/chat";
import { SkillItemCard, SkillsHeaderBar } from "./ChatSettingsSkillsTabParts";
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

  const reloadAndNotify = async () => {
    await loadSkills();
    onSkillsChanged?.();
  };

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
      await reloadAndNotify();
    } finally {
      setSaving(false);
    }
  };

  const runSkillJsonAction = async (
    method: "PATCH" | "POST",
    body: Record<string, unknown>
  ) => {
    await fetch("/api/chat/skills", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await reloadAndNotify();
  };

  const handleDelete = async (s: ChatSkillItem) => {
    await fetch(`/api/chat/skills?id=${encodeURIComponent(s.id)}`, {
      method: "DELETE",
    });
    if (editingId === s.id) resetEditor();
    await reloadAndNotify();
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
      await reloadAndNotify();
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

      <SkillsHeaderBar
        isVi={isVi}
        count={skills.length}
        onImportClick={() => importInputRef.current?.click()}
        onCreateClick={() => {
          resetEditor();
          setEditorOpen(true);
        }}
      />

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
            <SkillItemCard
              key={s.id}
              skill={s}
              isVi={isVi}
              onToggle={() =>
                void runSkillJsonAction("PATCH", { id: s.id, enabled: !s.enabled })
              }
              onEdit={() => openEdit(s)}
              onDuplicate={() =>
                void runSkillJsonAction("POST", { action: "duplicate", sourceId: s.id })
              }
              onReset={() =>
                void runSkillJsonAction("POST", { action: "reset", sourceId: s.id })
              }
              onDelete={() => void handleDelete(s)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
