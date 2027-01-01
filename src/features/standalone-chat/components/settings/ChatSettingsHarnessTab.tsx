"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import type {
  PermissionDecision,
  PermissionRule,
  PermissionRuleScope,
} from "@/core";
import {
  PermissionRuleForm,
  PermissionRulesList,
} from "./ChatSettingsHarnessRulesParts";
import { ChatSettingsHarnessSubagents } from "./ChatSettingsHarnessSubagents";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

interface ChatSettingsHarnessTabProps {
  locale: "vi" | "en";
  activeSessionId?: string | null;
  activeProjectId?: string | null;
  onNavigateExternal?: () => void;
}

export function ChatSettingsHarnessTab({
  locale,
  activeSessionId,
  activeProjectId,
  onNavigateExternal,
}: ChatSettingsHarnessTabProps) {
  const isVi = locale === "vi";
  const [rules, setRules] = useState<PermissionRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<"all" | PermissionRuleScope>("all");
  const [scope, setScope] = useState<PermissionRuleScope>("global");
  const [toolPattern, setToolPattern] = useState("");
  const [argPattern, setArgPattern] = useState("");
  const [decision, setDecision] = useState<PermissionDecision>("allow");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const qs = scopeFilter !== "all" ? `?scope=${scopeFilter}` : "";
      const res = await fetch(`/api/chat/permission-rules${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { rules?: PermissionRule[] };
        setRules(Array.isArray(data.rules) ? data.rules : []);
      }
    } finally {
      setLoading(false);
    }
  }, [scopeFilter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createRule = async (payload?: {
    scope: PermissionRuleScope;
    toolPattern: string;
    argPattern?: string;
    decision: PermissionDecision;
    note?: string;
  }) => {
    const body = payload ?? {
      scope,
      toolPattern: toolPattern.trim(),
      argPattern: argPattern.trim(),
      decision,
      note: note.trim(),
    };
    if (!body.toolPattern) return;
    if (body.scope === "session" && !activeSessionId) {
      setErr(
        isVi
          ? "Chưa có phiên đang lưu để gắn luật cấp Session. Hãy chọn Global hoặc gửi tin nhắn đầu tiên."
          : "No saved active session for Session scope. Use Global or send a first message."
      );
      return;
    }
    if (body.scope === "project" && !activeProjectId) {
      setErr(
        isVi
          ? "Phiên hiện tại chưa thuộc Dự án nào để gắn luật cấp Project."
          : "Active session is not inside a Project for Project scope."
      );
      return;
    }

    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/chat/permission-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: body.scope,
          projectId: body.scope === "project" ? activeProjectId : null,
          sessionId: body.scope === "session" ? activeSessionId : null,
          toolPattern: body.toolPattern,
          argPattern: body.argPattern || undefined,
          decision: body.decision,
          note: body.note || undefined,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(data.error || (isVi ? "Không thể lưu luật phân quyền." : "Failed to save rule."));
        return;
      }
      if (!payload) {
        setToolPattern("");
        setArgPattern("");
        setNote("");
      }
      void refresh();
    } finally {
      setSaving(false);
    }
  };

  const deleteRule = async (id: string) => {
    await fetch(`/api/chat/permission-rules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    void refresh();
  };

  return (
    <div className="space-y-6">
      {/* Granular Permission Rules */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>
              {isVi
                ? `Luật phân quyền công cụ chi tiết (${rules.length})`
                : `Granular Tool Permission Rules (${rules.length})`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {(["all", "global", "project", "session"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScopeFilter(s)}
                className="rounded-full px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    scopeFilter === s ? "var(--accent-soft)" : "var(--bg-secondary)",
                  color: scopeFilter === s ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {s === "all" ? (isVi ? "Tất cả" : "All") : s}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-muted)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <PermissionRuleForm
          isVi={isVi}
          scope={scope}
          toolPattern={toolPattern}
          argPattern={argPattern}
          decision={decision}
          note={note}
          saving={saving}
          err={err}
          onScopeChange={setScope}
          onToolPatternChange={setToolPattern}
          onArgPatternChange={setArgPattern}
          onDecisionChange={setDecision}
          onNoteChange={setNote}
          onCreateRule={(payload) => void createRule(payload)}
        />

        <PermissionRulesList
          isVi={isVi}
          rules={rules}
          onDeleteRule={(id) => void deleteRule(id)}
        />
      </section>

      <ChatSettingsHarnessSubagents
        locale={locale}
        activeSessionId={activeSessionId}
      />

      <ExternalSettingsLinkBar
        locale={locale}
        activeSessionId={activeSessionId}
        currentChatTab="harness"
        onNavigate={onNavigateExternal}
        links={[
          { tab: "chat-tools", labelVi: "Công cụ & Quyền hệ thống", labelEn: "System Tools & Permissions" },
          { tab: "scope-overrides", labelVi: "Ghi đè theo Khóa học/Tài liệu", labelEn: "Scope Overrides" },
        ]}
      />
    </div>
  );
}
