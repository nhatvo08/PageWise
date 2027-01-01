"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Brain, Layers, Pin, Plus, Sparkles, Trash2 } from "lucide-react";
import type {
  ChatInstructionRuleItem,
  ChatMemoryCategory,
  ChatMemoryEntryItem,
  InstructionRuleScope,
} from "@/core";
import { translations } from "@/lib/i18n/translations";

export interface HierarchicalRulesMemoryPanelProps {
  locale: "vi" | "en";
}

function InstructionRulesSection(props: {
  isVi: boolean;
  heading: string;
  rules: ChatInstructionRuleItem[];
  ruleTitle: string;
  ruleScope: InstructionRuleScope;
  ruleBody: string;
  onRuleTitleChange: (v: string) => void;
  onRuleScopeChange: (v: InstructionRuleScope) => void;
  onRuleBodyChange: (v: string) => void;
  onAddRule: () => void;
  onRemoveRule: (id: string) => void;
}) {
  const { isVi, heading, rules, ruleTitle, ruleScope, ruleBody } = props;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {heading} ({rules.length})
        </span>
      </div>

      <div
        className="rounded-2xl border p-3 space-y-2"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={ruleTitle}
            onChange={(e) => props.onRuleTitleChange(e.target.value)}
            placeholder={isVi ? "Tên quy tắc (vd: Phong cách code)" : "Rule title (e.g. Coding style)"}
            className="flex-1 min-w-[160px] rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <select
            value={ruleScope}
            onChange={(e) => props.onRuleScopeChange(e.target.value as InstructionRuleScope)}
            className="rounded-lg border px-2 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="global">Global</option>
            <option value="project">Project</option>
            <option value="session">Session</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={ruleBody}
          onChange={(e) => props.onRuleBodyChange(e.target.value)}
          placeholder={
            isVi
              ? "Nội dung quy tắc Markdown (tự nạp vào Static Cache Prefix cho Global/Project)..."
              : "Markdown instruction rule (loaded into Static Cache Prefix for Global/Project)..."
          }
          className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="button"
          onClick={props.onAddRule}
          disabled={!ruleTitle.trim() || !ruleBody.trim()}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          <Plus className="h-3 w-3" />
          <span>{isVi ? "Thêm quy tắc" : "Add rule"}</span>
        </button>
      </div>

      {rules.length > 0 && (
        <div className="space-y-1.5">
          {rules.map((r) => (
            <div
              key={r.id}
              className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-mono uppercase"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {r.scope}
                  </span>
                  <span className="font-semibold truncate">{r.title}</span>
                </div>
                <p className="mt-0.5 text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                  {r.contentMarkdown}
                </p>
              </div>
              <button
                type="button"
                onClick={() => props.onRemoveRule(r.id)}
                className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function AutoMemorySection(props: {
  isVi: boolean;
  heading: string;
  memories: ChatMemoryEntryItem[];
  memDraft: string;
  memCategory: ChatMemoryCategory;
  onMemDraftChange: (v: string) => void;
  onMemCategoryChange: (v: ChatMemoryCategory) => void;
  onAddMemory: () => void;
  onTogglePinMemory: (item: ChatMemoryEntryItem) => void;
  onRemoveMemory: (id: string) => void;
}) {
  const { isVi, heading, memories, memDraft, memCategory } = props;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {heading} ({memories.length})
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={memDraft}
          onChange={(e) => props.onMemDraftChange(e.target.value)}
          placeholder={
            isVi
              ? "Thêm ghi nhớ dài hạn (sở thích, quyết định, ngữ cảnh)..."
              : "Add a persistent memory (preference, decision, workflow)..."
          }
          className="flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <select
          value={memCategory}
          onChange={(e) => props.onMemCategoryChange(e.target.value as ChatMemoryCategory)}
          className="rounded-lg border px-2 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <option value="preference">Preference</option>
          <option value="decision">Decision</option>
          <option value="fact">Fact</option>
          <option value="workflow">Workflow</option>
        </select>
        <button
          type="button"
          onClick={props.onAddMemory}
          disabled={!memDraft.trim()}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          <Plus className="h-3 w-3" />
          <span>{isVi ? "Lưu" : "Save"}</span>
        </button>
      </div>

      {memories.length > 0 && (
        <div className="space-y-1.5">
          {memories.map((m) => (
            <div
              key={m.id}
              className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: m.pinned ? "var(--accent)" : "var(--border-subtle)",
              }}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-mono"
                    style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" }}
                  >
                    {m.category}
                  </span>
                  {m.provenance === "auto_extracted" && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px]"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>Auto</span>
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] break-words" style={{ color: "var(--text-primary)" }}>
                  {m.content}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => props.onTogglePinMemory(m)}
                  title={m.pinned ? (isVi ? "Bỏ ghim" : "Unpin") : isVi ? "Ghim ưu tiên" : "Pin memory"}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{ color: m.pinned ? "var(--accent)" : "var(--text-muted)" }}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onRemoveMemory(m.id)}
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
  );
}

export function HierarchicalRulesMemoryPanel({
  locale,
}: HierarchicalRulesMemoryPanelProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [rules, setRules] = useState<ChatInstructionRuleItem[]>([]);
  const [memories, setMemories] = useState<ChatMemoryEntryItem[]>([]);
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleScope, setRuleScope] = useState<InstructionRuleScope>("global");
  const [ruleBody, setRuleBody] = useState("");
  const [memDraft, setMemDraft] = useState("");
  const [memCategory, setMemCategory] = useState<ChatMemoryCategory>("preference");

  const refresh = useCallback(async () => {
    try {
      const [rRes, mRes] = await Promise.all([
        fetch("/api/chat/rules", { cache: "no-store" }),
        fetch("/api/chat/memories", { cache: "no-store" }),
      ]);
      if (rRes.ok) {
        const rd = (await rRes.json()) as { rules?: ChatInstructionRuleItem[] };
        if (Array.isArray(rd.rules)) setRules(rd.rules);
      }
      if (mRes.ok) {
        const md = (await mRes.json()) as { memories?: ChatMemoryEntryItem[] };
        if (Array.isArray(md.memories)) setMemories(md.memories);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addRule = async () => {
    if (!ruleTitle.trim() || !ruleBody.trim()) return;
    const res = await fetch("/api/chat/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: ruleScope,
        title: ruleTitle.trim(),
        contentMarkdown: ruleBody.trim(),
        enabled: true,
      }),
    });
    if (res.ok) {
      setRuleTitle("");
      setRuleBody("");
      void refresh();
    }
  };

  const removeRule = async (id: string) => {
    await fetch(`/api/chat/rules?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    void refresh();
  };

  const addMemory = async () => {
    if (!memDraft.trim()) return;
    const res = await fetch("/api/chat/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "global",
        category: memCategory,
        content: memDraft.trim(),
        provenance: "manual",
        pinned: true,
      }),
    });
    if (res.ok) {
      setMemDraft("");
      void refresh();
    }
  };

  const togglePinMemory = async (item: ChatMemoryEntryItem) => {
    await fetch("/api/chat/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        scope: item.scope,
        projectId: item.projectId,
        category: item.category,
        content: item.content,
        pinned: !item.pinned,
      }),
    });
    void refresh();
  };

  const removeMemory = async (id: string) => {
    await fetch(`/api/chat/memories?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    void refresh();
  };

  return (
    <div className="space-y-5">
      <InstructionRulesSection
        isVi={isVi}
        heading={t.chatHierarchicalRulesHeading}
        rules={rules}
        ruleTitle={ruleTitle}
        ruleScope={ruleScope}
        ruleBody={ruleBody}
        onRuleTitleChange={setRuleTitle}
        onRuleScopeChange={setRuleScope}
        onRuleBodyChange={setRuleBody}
        onAddRule={() => void addRule()}
        onRemoveRule={(id) => void removeRule(id)}
      />

      <AutoMemorySection
        isVi={isVi}
        heading={t.chatAutoMemoryHeading}
        memories={memories}
        memDraft={memDraft}
        memCategory={memCategory}
        onMemDraftChange={setMemDraft}
        onMemCategoryChange={setMemCategory}
        onAddMemory={() => void addMemory()}
        onTogglePinMemory={(m) => void togglePinMemory(m)}
        onRemoveMemory={(id) => void removeMemory(id)}
      />
    </div>
  );
}
