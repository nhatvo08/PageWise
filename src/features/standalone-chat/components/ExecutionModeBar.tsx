"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ClipboardList,
  MessageSquare,
  Plus,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import {
  formatPermissionRuleExpression,
  resolveExecutionMode,
  type ExecutionMode,
  type PermissionRule,
} from "@/core";
import { translations } from "@/lib/i18n/translations";
import type { StandaloneRuntimeOptions } from "../types";

export interface ExecutionModeBarProps {
  runtimeOptions: StandaloneRuntimeOptions;
  sessionId?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
}

const MODE_ORDER: readonly ExecutionMode[] = ["ask", "plan", "guided", "autonomous"];

function PermissionRulesMiniDrawer({
  isVi,
  rules,
  showRules,
  ruleExpr,
  onToggleShowRules,
  onRuleExprChange,
  onAddRule,
  onRemoveRule,
}: {
  isVi: boolean;
  rules: PermissionRule[];
  showRules: boolean;
  ruleExpr: string;
  onToggleShowRules: () => void;
  onRuleExprChange: (v: string) => void;
  onAddRule: () => void;
  onRemoveRule: (id: string) => void;
}) {
  return (
    <div
      className="pt-2 border-t space-y-2"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <button
        type="button"
        onClick={onToggleShowRules}
        className="w-full flex items-center justify-between text-[11px] font-medium cursor-pointer"
        style={{ color: "var(--text-secondary)" }}
      >
        <span>
          {isVi ? "Quy tắc cấp quyền" : "Permission rules"}
          {rules.length > 0 ? ` (${rules.length})` : ""}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${showRules ? "rotate-180" : ""}`}
        />
      </button>

      {showRules && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={ruleExpr}
              onChange={(e) => onRuleExprChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onAddRule();
                }
              }}
              placeholder={
                isVi
                  ? "vd: sandbox_run_local_command(npm test*)"
                  : "e.g. sandbox_run_local_command(npm test*)"
              }
              className="flex-1 min-w-0 rounded-lg border px-2 py-1 font-mono text-[10.5px] outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="button"
              disabled={!ruleExpr.trim()}
              onClick={onAddRule}
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              title={isVi ? "Thêm quy tắc tự duyệt" : "Add allow rule"}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {rules.length === 0 ? (
            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {isVi ? "Chưa có quy tắc tùy chỉnh nào." : "No custom permission rules yet."}
            </p>
          ) : (
            <div className="max-h-28 overflow-y-auto pw-chat-scroll-subtle space-y-1">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10px]"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="font-mono truncate">
                    {formatPermissionRuleExpression(r)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveRule(r.id)}
                    className="shrink-0 p-0.5 cursor-pointer hover:opacity-80"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const ExecutionModeBar = React.memo(function ExecutionModeBar({
  runtimeOptions,
  sessionId,
  projectId,
  locale,
  onChangeRuntimeOptions,
}: ExecutionModeBarProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const activeMode = resolveExecutionMode(runtimeOptions);
  const [open, setOpen] = useState(false);
  const [rules, setRules] = useState<PermissionRule[]>([]);
  const [showRules, setShowRules] = useState(false);
  const [ruleExpr, setRuleExpr] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);

  const loadRules = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (sessionId) params.set("sessionId", sessionId);
      const res = await fetch(`/api/chat/permission-rules?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { rules?: PermissionRule[] };
        if (Array.isArray(data.rules)) setRules(data.rules);
      }
    } catch {
      // non-fatal
    }
  }, [sessionId]);

  useEffect(() => {
    if (!open) return;
    void loadRules();
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [loadRules, open]);

  const selectMode = (mode: ExecutionMode) => {
    onChangeRuntimeOptions({
      executionMode: mode,
      autonomyMode: mode === "autonomous" ? "autonomous" : "guided",
      autoApproveSafeWrites: mode === "autonomous",
      ...(mode === "plan" || mode === "guided" || mode === "autonomous"
        ? { workspaceTools: true }
        : {}),
    });
  };

  const addPatternRule = async () => {
    const expr = ruleExpr.trim();
    if (!expr) return;
    const res = await fetch("/api/chat/permission-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: sessionId ? "session" : "global",
        sessionId: sessionId ?? null,
        projectId: projectId ?? null,
        expression: expr,
        decision: "allow",
      }),
    });
    if (res.ok) {
      setRuleExpr("");
      void loadRules();
    }
  };

  const removeRule = async (id: string) => {
    await fetch(`/api/chat/permission-rules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    void loadRules();
  };

  const meta: Record<
    ExecutionMode,
    { label: string; desc: string; icon: React.ReactNode }
  > = {
    ask: {
      label: t.chatModeAsk,
      desc: t.chatModeAskHint,
      icon: <MessageSquare className="h-3.5 w-3.5 shrink-0" />,
    },
    plan: {
      label: t.chatModePlan,
      desc: t.chatModePlanHint,
      icon: <ClipboardList className="h-3.5 w-3.5 shrink-0" />,
    },
    guided: {
      label: t.chatModeGuided,
      desc: t.chatModeGuidedHint,
      icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />,
    },
    autonomous: {
      label: t.chatModeAuto,
      desc: t.chatModeAutoHint,
      icon: <Zap className="h-3.5 w-3.5 shrink-0" />,
    },
  };

  const activeInfo = meta[activeMode];

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title={`${t.chatModeGroupLabel}: ${activeInfo.label} — ${activeInfo.desc}`}
        className="inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)]"
        style={{
          backgroundColor:
            open || activeMode === "plan" || activeMode === "autonomous"
              ? "var(--accent-soft)"
              : "var(--bg-secondary)",
          borderColor:
            open || activeMode === "plan" || activeMode === "autonomous"
              ? "var(--accent)"
              : "var(--border-subtle)",
          color:
            open || activeMode === "plan" || activeMode === "autonomous"
              ? "var(--accent)"
              : "var(--text-secondary)",
        }}
      >
        {activeInfo.icon}
        <span className="hidden sm:inline max-w-[78px] truncate">
          {activeInfo.label}
        </span>
        <ChevronDown className="h-3 w-3 opacity-75 shrink-0" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.chatModeGroupLabel}
          className="absolute bottom-full right-0 mb-2 z-50 w-72 max-w-[90vw] rounded-2xl border p-2.5 shadow-xl space-y-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          <div
            className="px-1 text-[10.5px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {t.chatModeGroupLabel}
          </div>

          <div className="space-y-1">
            {MODE_ORDER.map((mode) => {
              const selected = activeMode === mode;
              const info = meta[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    selectMode(mode);
                    setOpen(false);
                  }}
                  className="w-full flex items-start justify-between gap-2 rounded-xl border px-2.5 py-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                  style={{
                    backgroundColor: selected ? "var(--accent-soft)" : "transparent",
                    borderColor: selected ? "var(--accent)" : "transparent",
                  }}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className="mt-0.5 shrink-0"
                      style={{ color: selected ? "var(--accent)" : "var(--text-secondary)" }}
                    >
                      {info.icon}
                    </span>
                    <div className="min-w-0">
                      <div
                        className="font-semibold text-[11.5px]"
                        style={{ color: selected ? "var(--accent)" : "var(--text-primary)" }}
                      >
                        {info.label}
                      </div>
                      <div
                        className="text-[10px] leading-snug mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {info.desc}
                      </div>
                    </div>
                  </div>
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 mt-0.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <PermissionRulesMiniDrawer
            isVi={isVi}
            rules={rules}
            showRules={showRules}
            ruleExpr={ruleExpr}
            onToggleShowRules={() => setShowRules((v) => !v)}
            onRuleExprChange={setRuleExpr}
            onAddRule={() => void addPatternRule()}
            onRemoveRule={(id) => void removeRule(id)}
          />
        </div>
      )}
    </div>
  );
});
