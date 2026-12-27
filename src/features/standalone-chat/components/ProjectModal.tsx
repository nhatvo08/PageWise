"use client";

import { ChatFormDialog } from "./ChatFormDialog";
import React, { useEffect, useState } from "react";
import { FolderPlus, X } from "lucide-react";
import type { ProviderRow } from "@/features/settings";
import { searchWorkspaceRefsApi } from "../api";
import type { ChatProjectItem, WorkspaceRefItem } from "../types";
import {
  PROJECT_COLORS,
  ProjectBasicFields,
  ProjectModalFooter,
  ProjectPinnedRefsSection,
} from "./ProjectModalParts";

interface ProjectModalProps {
  open: boolean;
  editing: ChatProjectItem | null;
  providers: ProviderRow[];
  locale: "vi" | "en";
  onClose: () => void;
  onSave: (payload: Partial<ChatProjectItem> & { name: string }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ProjectModal({
  open,
  editing,
  providers,
  locale,
  onClose,
  onSave,
  onDelete,
}: ProjectModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [defaultProviderId, setDefaultProviderId] = useState<string>("");
  const [pinnedRefs, setPinnedRefs] = useState<WorkspaceRefItem[]>([]);
  const [refQuery, setRefQuery] = useState("");
  const [refResults, setRefResults] = useState<WorkspaceRefItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setDescription(editing?.description ?? "");
    setColor(editing?.color || PROJECT_COLORS[0]);
    setSystemPrompt(editing?.systemPrompt ?? "");
    setDefaultProviderId(editing?.defaultProviderId ?? "");
    setPinnedRefs(editing?.pinnedRefs ?? []);
    setRefQuery("");
    setRefResults([]);
  }, [editing, open]);

  useEffect(() => {
    if (!open || !refQuery.trim()) {
      setRefResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchWorkspaceRefsApi(refQuery.trim()).then((list) => {
        if (!cancelled) setRefResults(list.slice(0, 8));
      });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, refQuery]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: editing?.id,
        name: name.trim(),
        description: description.trim(),
        color,
        systemPrompt: systemPrompt.trim(),
        defaultProviderId: defaultProviderId || null,
        pinnedRefs,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const title = editing
    ? locale === "vi"
      ? "Chỉnh sửa Dự án / Thư mục"
      : "Edit Project"
    : locale === "vi"
      ? "Tạo Dự án / Thư mục mới"
      : "New Project";

  return (
    <ChatFormDialog onClose={onClose} onSubmit={handleSubmit}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderPlus className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h3 className="text-sm font-semibold">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 cursor-pointer opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3">
        <ProjectBasicFields
          locale={locale}
          providers={providers}
          name={name}
          setName={setName}
          defaultProviderId={defaultProviderId}
          setDefaultProviderId={setDefaultProviderId}
          color={color}
          setColor={setColor}
          description={description}
          setDescription={setDescription}
          systemPrompt={systemPrompt}
          setSystemPrompt={setSystemPrompt}
        />
        <ProjectPinnedRefsSection
          locale={locale}
          pinnedRefs={pinnedRefs}
          setPinnedRefs={setPinnedRefs}
          refQuery={refQuery}
          setRefQuery={setRefQuery}
          refResults={refResults}
          setRefResults={setRefResults}
        />
      </div>

      <ProjectModalFooter
        editing={editing}
        locale={locale}
        saving={saving}
        canSave={Boolean(name.trim())}
        onDelete={onDelete}
        onClose={onClose}
      />
    </ChatFormDialog>
  );
}
