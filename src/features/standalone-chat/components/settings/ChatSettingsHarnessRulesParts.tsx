"use client";

import React from "react";
import { Plus, ShieldAlert, Trash2 } from "lucide-react";
import type {
  PermissionDecision,
  PermissionRule,
  PermissionRuleScope,
} from "@/core";

const QUICK_RULE_PRESETS: Array<{
  labelVi: string;
  labelEn: string;
  toolPattern: string;
  argPattern?: string;
  decision: PermissionDecision;
  noteVi: string;
  noteEn: string;
}> = [
  {
    labelVi: "Cho phép đọc tài liệu & ghi chú",
    labelEn: "Auto-allow read tools",
    toolPattern: "read_*",
    decision: "allow",
    noteVi: "Tự duyệt các công cụ chỉ đọc",
    noteEn: "Auto-allow read-only tools",
  },
  {
    labelVi: "Luôn hỏi trước khi ghi file",
    labelEn: "Always ask on writes",
    toolPattern: "write_*",
    decision: "ask",
    noteVi: "Yêu cầu xác nhận trước thao tác ghi",
    noteEn: "Require explicit confirmation on writes",
  },
  {
    labelVi: "Chặn thao tác xóa",
    labelEn: "Deny delete tools",
    toolPattern: "delete_*",
    decision: "deny",
    noteVi: "Ngăn AI tự động xóa dữ liệu",
    noteEn: "Block destructive delete tools",
  },
];

const DECISION_STYLE: Record<
  PermissionDecision,
  { bg: string; color: string; labelVi: string; labelEn: string }
> = {
  allow: {
    bg: "rgba(16,185,129,0.14)",
    color: "#10b981",
    labelVi: "Cho phép",
    labelEn: "Allow",
  },
  ask: {
    bg: "rgba(245,158,11,0.15)",
    color: "#f59e0b",
    labelVi: "Hỏi xác nhận",
    labelEn: "Ask",
  },
  deny: {
    bg: "var(--danger-soft)",
    color: "var(--danger)",
    labelVi: "Chặn",
    labelEn: "Deny",
  },
};

export function PermissionRuleForm(props: {
  isVi: boolean;
  scope: PermissionRuleScope;
  toolPattern: string;
  argPattern: string;
  decision: PermissionDecision;
  note: string;
  saving: boolean;
  err: string | null;
  onScopeChange: (v: PermissionRuleScope) => void;
  onToolPatternChange: (v: string) => void;
  onArgPatternChange: (v: string) => void;
  onDecisionChange: (v: PermissionDecision) => void;
  onNoteChange: (v: string) => void;
  onCreateRule: (payload?: {
    scope: PermissionRuleScope;
    toolPattern: string;
    argPattern?: string;
    decision: PermissionDecision;
    note?: string;
  }) => void;
}) {
  const { isVi, scope, toolPattern, argPattern, decision, note, saving, err } = props;

  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <select
          value={scope}
          onChange={(e) => props.onScopeChange(e.target.value as PermissionRuleScope)}
          className="rounded-xl border px-2.5 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="global">Global</option>
          <option value="project">Project</option>
          <option value="session">Session</option>
        </select>

        <input
          type="text"
          value={toolPattern}
          onChange={(e) => props.onToolPatternChange(e.target.value)}
          placeholder={isVi ? "Mẫu tool (vd: write_*, *)" : "Tool pattern (e.g. write_*, *)"}
          className="rounded-xl border px-2.5 py-1.5 text-xs font-mono outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />

        <input
          type="text"
          value={argPattern}
          onChange={(e) => props.onArgPatternChange(e.target.value)}
          placeholder={isVi ? "Mẫu đối số (tùy chọn)" : "Arg pattern (optional)"}
          className="rounded-xl border px-2.5 py-1.5 text-xs font-mono outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />

        <select
          value={decision}
          onChange={(e) => props.onDecisionChange(e.target.value as PermissionDecision)}
          className="rounded-xl border px-2.5 py-1.5 text-xs font-semibold outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="allow">{isVi ? "Allow · Tự duyệt" : "Allow · Auto-approve"}</option>
          <option value="ask">{isVi ? "Ask · Hỏi xác nhận" : "Ask · Confirm first"}</option>
          <option value="deny">{isVi ? "Deny · Chặn hoàn toàn" : "Deny · Always block"}</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={note}
          onChange={(e) => props.onNoteChange(e.target.value)}
          placeholder={
            isVi
              ? "Ghi chú lý do luật này (tùy chọn)..."
              : "Optional note explaining this policy..."
          }
          className="flex-1 min-w-[200px] rounded-xl border px-2.5 py-1.5 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
        <button
          type="button"
          disabled={saving || !toolPattern.trim()}
          onClick={() => props.onCreateRule()}
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isVi ? "Thêm luật" : "Add rule"}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Mẫu nhanh:" : "Quick presets:"}
        </span>
        {QUICK_RULE_PRESETS.map((preset) => (
          <button
            key={preset.toolPattern}
            type="button"
            disabled={saving}
            onClick={() =>
              props.onCreateRule({
                scope: "global",
                toolPattern: preset.toolPattern,
                argPattern: preset.argPattern,
                decision: preset.decision,
                note: isVi ? preset.noteVi : preset.noteEn,
              })
            }
            className="rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            + {isVi ? preset.labelVi : preset.labelEn}
          </button>
        ))}
      </div>

      {err && (
        <p className="text-[11px] flex items-center gap-1" style={{ color: "var(--danger)" }}>
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{err}</span>
        </p>
      )}
    </div>
  );
}

export function PermissionRulesList({
  isVi,
  rules,
  onDeleteRule,
}: {
  isVi: boolean;
  rules: PermissionRule[];
  onDeleteRule: (id: string) => void;
}) {
  if (rules.length === 0) {
    return (
      <p className="text-xs px-1" style={{ color: "var(--text-muted)" }}>
        {isVi
          ? "Chưa có luật phân quyền chi tiết nào. Hệ thống đang áp dụng chính sách mặc định theo mức rủi ro của công cụ."
          : "No granular permission rules yet. Tools currently follow default risk-tier approval policies."}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {rules.map((r) => {
        const badge = DECISION_STYLE[r.decision] ?? DECISION_STYLE.ask;
        return (
          <div
            key={r.id}
            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: badge.bg, color: badge.color }}
                >
                  {isVi ? badge.labelVi : badge.labelEn}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 text-[9.5px] font-mono uppercase"
                  style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-muted)" }}
                >
                  {r.scope}
                </span>
                <code className="font-mono text-[11.5px] font-semibold">
                  {r.toolPattern}
                  {r.argPattern ? `(${r.argPattern})` : ""}
                </code>
              </div>
              {r.note && (
                <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                  {r.note}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDeleteRule(r.id)}
              className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)] shrink-0"
              style={{ color: "var(--danger)" }}
              title={isVi ? "Xóa luật" : "Delete rule"}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
