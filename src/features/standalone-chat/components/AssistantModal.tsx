"use client";

import { ChatFormDialog } from "./ChatFormDialog";
import React, { useEffect, useState } from "react";
import { Bot, Trash2, X } from "lucide-react";
import type { ProviderRow } from "@/features/settings";
import type { ChatAssistantItem } from "../types";

interface AssistantModalProps {
  open: boolean;
  editing: ChatAssistantItem | null;
  providers: ProviderRow[];
  locale: "vi" | "en";
  onClose: () => void;
  onSave: (
    payload: Partial<ChatAssistantItem> & { name: string }
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

interface AssistantModalFieldsProps {
  locale: "vi" | "en";
  providers: ProviderRow[];
  name: string;
  setName: (v: string) => void;
  defaultProviderId: string;
  setDefaultProviderId: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  systemPrompt: string;
  setSystemPrompt: (v: string) => void;
  webSearch: boolean;
  setWebSearch: (v: boolean) => void;
  workspaceTools: boolean;
  setWorkspaceTools: (v: boolean) => void;
  startersText: string;
  setStartersText: (v: string) => void;
}

function AssistantModalFields({
  locale,
  providers,
  name,
  setName,
  defaultProviderId,
  setDefaultProviderId,
  description,
  setDescription,
  systemPrompt,
  setSystemPrompt,
  webSearch,
  setWebSearch,
  workspaceTools,
  setWorkspaceTools,
  startersText,
  setStartersText,
}: AssistantModalFieldsProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">
            {locale === "vi" ? "Tên trợ lý *" : "Assistant name *"}
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              locale === "vi"
                ? "VD: Chuyên gia SQL, Reviewer IELTS..."
                : "e.g., SQL Expert, Writing Coach..."
            }
            className="w-full rounded-lg border px-3 py-1.5 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {locale === "vi" ? "Model mặc định" : "Preferred model"}
          </label>
          <select
            value={defaultProviderId}
            onChange={(e) => setDefaultProviderId(e.target.value)}
            className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">
              {locale === "vi" ? "Theo mặc định chung" : "Inherit default"}
            </option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">
          {locale === "vi" ? "Mô tả ngắn" : "Description"}
        </label>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">System Prompt</label>
        <textarea
          rows={4}
          maxLength={6000}
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder={
            locale === "vi"
              ? "Mô tả vai trò, phong cách trả lời và quy tắc của trợ lý này..."
              : "Describe this assistant's persona, tone, and rules..."
          }
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="flex flex-wrap gap-4 text-xs">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={webSearch}
            onChange={(e) => setWebSearch(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>{locale === "vi" ? "Bật sẵn Web Search" : "Enable Web Search"}</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={workspaceTools}
            onChange={(e) => setWorkspaceTools(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>
            {locale === "vi"
              ? "Bật sẵn Công cụ thư viện PageWise"
              : "Enable PageWise Workspace Tools"}
          </span>
        </label>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">
          {locale === "vi"
            ? "Câu hỏi gợi ý mở đầu (mỗi dòng 1 câu)"
            : "Starter prompts (one per line)"}
        </label>
        <textarea
          rows={3}
          value={startersText}
          onChange={(e) => setStartersText(e.target.value)}
          className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
    </div>
  );
}

interface AssistantModalFooterProps {
  editing: ChatAssistantItem | null;
  locale: "vi" | "en";
  saving: boolean;
  canSave: boolean;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

function AssistantModalFooter({
  editing,
  locale,
  saving,
  canSave,
  onDelete,
  onClose,
}: AssistantModalFooterProps) {
  return (
    <div className="flex items-center justify-between pt-1">
      {editing && !editing.isBuiltIn && onDelete ? (
        <button
          type="button"
          onClick={() => {
            void onDelete(editing.id).then(onClose);
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Xóa trợ lý" : "Delete"}</span>
        </button>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {locale === "vi" ? "Hủy" : "Cancel"}
        </button>
        <button
          type="submit"
          disabled={saving || !canSave}
          className="rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving ? "..." : locale === "vi" ? "Lưu trợ lý" : "Save Assistant"}
        </button>
      </div>
    </div>
  );
}

export function AssistantModal({
  open,
  editing,
  providers,
  locale,
  onClose,
  onSave,
  onDelete,
}: AssistantModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [defaultProviderId, setDefaultProviderId] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const [workspaceTools, setWorkspaceTools] = useState(false);
  const [startersText, setStartersText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setDescription(editing?.description ?? "");
    setSystemPrompt(editing?.systemPrompt ?? "");
    setDefaultProviderId(editing?.defaultProviderId ?? "");
    setWebSearch(Boolean(editing?.defaultRuntime?.webSearch));
    setWorkspaceTools(Boolean(editing?.defaultRuntime?.workspaceTools));
    setStartersText((editing?.starterPrompts ?? []).join("\n"));
  }, [editing, open]);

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
      const starterPrompts = startersText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6);
      await onSave({
        id: editing?.isBuiltIn ? undefined : editing?.id,
        name: name.trim(),
        description: description.trim(),
        systemPrompt: systemPrompt.trim(),
        defaultProviderId: defaultProviderId || null,
        defaultRuntime: {
          ...(editing?.defaultRuntime ?? {}),
          webSearch,
          workspaceTools,
        },
        starterPrompts,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const title =
    editing && !editing.isBuiltIn
      ? locale === "vi"
        ? "Chỉnh sửa Trợ lý tùy chỉnh"
        : "Edit Custom Assistant"
      : locale === "vi"
        ? "Tạo Trợ lý AI tùy chỉnh"
        : "Create Custom Assistant";

  return (
    <ChatFormDialog onClose={onClose} onSubmit={handleSubmit} scrollable>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4" style={{ color: "var(--accent)" }} />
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

      <AssistantModalFields
        locale={locale}
        providers={providers}
        name={name}
        setName={setName}
        defaultProviderId={defaultProviderId}
        setDefaultProviderId={setDefaultProviderId}
        description={description}
        setDescription={setDescription}
        systemPrompt={systemPrompt}
        setSystemPrompt={setSystemPrompt}
        webSearch={webSearch}
        setWebSearch={setWebSearch}
        workspaceTools={workspaceTools}
        setWorkspaceTools={setWorkspaceTools}
        startersText={startersText}
        setStartersText={setStartersText}
      />

      <AssistantModalFooter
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
