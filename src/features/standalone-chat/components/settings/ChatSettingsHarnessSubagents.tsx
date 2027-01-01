"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Pencil, Plus, RefreshCw, Square, Trash2, Wrench } from "lucide-react";
import type { CustomSubagentPreset, SubagentRunRecord } from "@/core";

interface ChatSettingsHarnessSubagentsProps {
  locale: "vi" | "en";
  activeSessionId?: string | null;
}

function SubagentPresetForm(props: {
  isVi: boolean;
  editingId: string | null;
  slug: string;
  name: string;
  description: string;
  systemPrompt: string;
  maxSteps: number;
  allowSandboxWrite: boolean;
  saving: boolean;
  err: string | null;
  onSlugChange: (v: string) => void;
  onNameChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onSystemPromptChange: (v: string) => void;
  onMaxStepsChange: (v: number) => void;
  onAllowSandboxWriteChange: (v: boolean) => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const {
    isVi,
    editingId,
    slug,
    name,
    description,
    systemPrompt,
    maxSteps,
    allowSandboxWrite,
    saving,
    err,
  } = props;
  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          value={slug}
          onChange={(e) => props.onSlugChange(e.target.value)}
          placeholder={isVi ? "Slug (vd: reviewer)" : "Slug (e.g. reviewer)"}
          className="rounded-xl border px-2.5 py-1.5 text-xs font-mono outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <input
          type="text"
          value={name}
          onChange={(e) => props.onNameChange(e.target.value)}
          placeholder={isVi ? "Tên hiển thị" : "Display name"}
          className="rounded-xl border px-2.5 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs shrink-0">
            <span style={{ color: "var(--text-muted)" }}>Max steps</span>
            <input
              type="number"
              min={2}
              max={16}
              value={maxSteps}
              onChange={(e) =>
                props.onMaxStepsChange(Math.max(2, Math.min(16, Number(e.target.value) || 8)))
              }
              className="w-16 rounded-xl border px-2 py-1 text-xs font-mono outline-none"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
        </div>
      </div>

      <input
        type="text"
        value={description}
        onChange={(e) => props.onDescriptionChange(e.target.value)}
        placeholder={isVi ? "Mô tả ngắn mục tiêu subagent..." : "Short description of subagent role..."}
        className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />

      <textarea
        rows={3}
        value={systemPrompt}
        onChange={(e) => props.onSystemPromptChange(e.target.value)}
        placeholder={
          isVi
            ? "System Prompt cho subagent (vai trò, quy chuẩn kiểm chứng, định dạng trả kết quả)..."
            : "Subagent System Prompt (role, verification checklist, return format)..."
        }
        className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={allowSandboxWrite}
            onChange={(e) => props.onAllowSandboxWriteChange(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>
            {isVi
              ? "Cho phép ghi file trong Sandbox cô lập"
              : "Allow writing files in isolated Sandbox"}
          </span>
        </label>

        <div className="flex items-center gap-1.5">
          {editingId && (
            <button
              type="button"
              onClick={props.onReset}
              className="rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isVi ? "Hủy" : "Cancel"}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={props.onSave}
            className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3 w-3" />
            <span>
              {editingId
                ? isVi
                  ? "Cập nhật Subagent"
                  : "Update Subagent"
                : isVi
                  ? "Thêm Subagent"
                  : "Add Subagent"}
            </span>
          </button>
        </div>
      </div>

      {err && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {err}
        </p>
      )}
    </div>
  );
}

function SubagentPresetsAndRuns(props: {
  isVi: boolean;
  presets: CustomSubagentPreset[];
  runs: SubagentRunRecord[];
  onEditPreset: (p: CustomSubagentPreset) => void;
  onDeletePreset: (id: string) => void;
  onAbortRun: (runId: string) => void;
}) {
  const { isVi, presets, runs, onEditPreset, onDeletePreset, onAbortRun } = props;
  return (
    <>
      {presets.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {presets.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border p-3 flex items-start justify-between gap-2 text-xs"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold truncate">{p.name}</span>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[9.5px]"
                    style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-muted)" }}
                  >
                    @{p.slug}
                  </span>
                </div>
                {p.description && (
                  <p className="text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                    {p.description}
                  </p>
                )}
                <div
                  className="flex items-center gap-2 text-[10px] font-mono"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>{p.maxSteps} steps</span>
                  <span>·</span>
                  <span>{p.allowSandboxWrite ? "Sandbox Write" : "Read-only"}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onEditPreset(p)}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(p.id)}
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

      {runs.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <div
            className="text-[11px] font-semibold flex items-center gap-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            <Wrench className="h-3 w-3" />
            <span>
              {isVi
                ? `Lượt chạy Subagent phiên hiện tại (${runs.length})`
                : `Active Session Subagent Runs (${runs.length})`}
            </span>
          </div>
          {runs.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold truncate">{r.role}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-mono uppercase"
                    style={{
                      backgroundColor:
                        r.status === "running"
                          ? "var(--accent-soft)"
                          : r.status === "error"
                            ? "var(--danger-soft)"
                            : "var(--bg-secondary)",
                      color:
                        r.status === "running"
                          ? "var(--accent)"
                          : r.status === "error"
                            ? "var(--danger)"
                            : "var(--text-muted)",
                    }}
                  >
                    {r.status}
                  </span>
                </div>
                {r.summary && (
                  <p className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                    {r.summary}
                  </p>
                )}
              </div>
              {r.status === "running" && (
                <button
                  type="button"
                  onClick={() => onAbortRun(r.id)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
                >
                  <Square className="h-3 w-3" />
                  <span>{isVi ? "Dừng" : "Abort"}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function ChatSettingsHarnessSubagents({
  locale,
  activeSessionId,
}: ChatSettingsHarnessSubagentsProps) {
  const isVi = locale === "vi";
  const [presets, setPresets] = useState<CustomSubagentPreset[]>([]);
  const [runs, setRuns] = useState<SubagentRunRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [maxSteps, setMaxSteps] = useState(8);
  const [allowSandboxWrite, setAllowSandboxWrite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const qs = activeSessionId
        ? `?sessionId=${encodeURIComponent(activeSessionId)}`
        : "";
      const res = await fetch(`/api/chat/subagents${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          customPresets?: CustomSubagentPreset[];
          runs?: SubagentRunRecord[];
        };
        setPresets(Array.isArray(data.customPresets) ? data.customPresets : []);
        setRuns(Array.isArray(data.runs) ? data.runs : []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeSessionId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const resetForm = () => {
    setEditingId(null);
    setSlug("");
    setName("");
    setDescription("");
    setSystemPrompt("");
    setMaxSteps(8);
    setAllowSandboxWrite(false);
    setErr(null);
  };

  const handleSave = async () => {
    if (!slug.trim() || !name.trim() || systemPrompt.trim().length < 8) {
      setErr(
        isVi
          ? "Cần nhập slug (≥2 ký tự), tên và System Prompt (≥8 ký tự)."
          : "Slug (≥2 chars), name, and System Prompt (≥8 chars) are required."
      );
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/chat/subagents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          slug: slug.trim(),
          name: name.trim(),
          description: description.trim(),
          systemPrompt: systemPrompt.trim(),
          maxSteps,
          allowSandboxWrite,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(body.error || (isVi ? "Lưu subagent thất bại." : "Failed to save subagent."));
        return;
      }
      resetForm();
      void refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/chat/subagents?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (editingId === id) resetForm();
    void refresh();
  };

  const handleRunAction = async (runId: string, action: "abort" | "discard_diff") => {
    await fetch(`/api/chat/subagents/${encodeURIComponent(runId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    void refresh();
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Bot className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {isVi
              ? `Hồ sơ Subagent tùy chỉnh (${presets.length})`
              : `Custom Subagent Profiles (${presets.length})`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-muted)" }}
          title={isVi ? "Làm mới" : "Refresh"}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <SubagentPresetForm
        isVi={isVi}
        editingId={editingId}
        slug={slug}
        name={name}
        description={description}
        systemPrompt={systemPrompt}
        maxSteps={maxSteps}
        allowSandboxWrite={allowSandboxWrite}
        saving={saving}
        err={err}
        onSlugChange={setSlug}
        onNameChange={setName}
        onDescriptionChange={setDescription}
        onSystemPromptChange={setSystemPrompt}
        onMaxStepsChange={setMaxSteps}
        onAllowSandboxWriteChange={setAllowSandboxWrite}
        onReset={resetForm}
        onSave={() => void handleSave()}
      />

      <SubagentPresetsAndRuns
        isVi={isVi}
        presets={presets}
        runs={runs}
        onEditPreset={(p) => {
          setEditingId(p.id);
          setSlug(p.slug);
          setName(p.name);
          setDescription(p.description);
          setSystemPrompt(p.systemPrompt);
          setMaxSteps(p.maxSteps);
          setAllowSandboxWrite(p.allowSandboxWrite);
        }}
        onDeletePreset={(id) => void handleDelete(id)}
        onAbortRun={(runId) => void handleRunAction(runId, "abort")}
      />
    </section>
  );
}
