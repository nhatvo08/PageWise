"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarClock, Loader2, Play, Plus, Trash2 } from "lucide-react";
import type { ScheduledWorkflowDTO, ScheduledWorkflowKind } from "@/features/chat-extensions";

interface ChatSettingsSchedulesTabProps {
  locale: "vi" | "en";
  onOpenSession?: (sessionId: string) => void;
}

const PRESET_EXPRS = [
  { value: "daily@08:00", labelVi: "Mỗi ngày lúc 08:00", labelEn: "Daily at 08:00" },
  { value: "daily@20:00", labelVi: "Mỗi tối lúc 20:00", labelEn: "Daily at 20:00" },
  { value: "weekly@mon:08:30", labelVi: "Thứ 2 hàng tuần 08:30", labelEn: "Weekly Mon 08:30" },
  { value: "interval@12h", labelVi: "Mỗi 12 giờ", labelEn: "Every 12 hours" },
];

function CreateScheduleForm(props: {
  isVi: boolean;
  name: string;
  kind: ScheduledWorkflowKind;
  scheduleExpr: string;
  customPrompt: string;
  creating: boolean;
  onNameChange: (v: string) => void;
  onKindChange: (v: ScheduledWorkflowKind) => void;
  onScheduleExprChange: (v: string) => void;
  onCustomPromptChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const { isVi, name, kind, scheduleExpr, customPrompt, creating } = props;
  return (
    <form
      onSubmit={props.onSubmit}
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold">
        <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
        <span>
          {isVi
            ? "Tạo lịch tự động (Briefing & Workflow)"
            : "Create Scheduled Briefing / Workflow"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          value={name}
          onChange={(e) => props.onNameChange(e.target.value)}
          placeholder={isVi ? "Tên lịch chạy..." : "Schedule name..."}
          className="rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <select
          value={kind}
          onChange={(e) => props.onKindChange(e.target.value as ScheduledWorkflowKind)}
          className="rounded-xl border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="daily_briefing">
            {isVi
              ? "Bản tin ôn tập (FSRS + Khái niệm yếu)"
              : "Daily Study Briefing (FSRS + Weak Concepts)"}
          </option>
          <option value="weekly_review">
            {isVi ? "Tổng kết tuần học tập" : "Weekly Learning Review"}
          </option>
          <option value="custom_workflow">
            {isVi ? "Quy trình tùy chỉnh" : "Custom Prompt Workflow"}
          </option>
        </select>
        <select
          value={scheduleExpr}
          onChange={(e) => props.onScheduleExprChange(e.target.value)}
          className="rounded-xl border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {PRESET_EXPRS.map((p) => (
            <option key={p.value} value={p.value}>
              {isVi ? p.labelVi : p.labelEn}
            </option>
          ))}
        </select>
      </div>

      <textarea
        rows={2}
        value={customPrompt}
        onChange={(e) => props.onCustomPromptChange(e.target.value)}
        placeholder={
          isVi
            ? "Chỉ dẫn bổ sung (tùy chọn): VD. Tập trung vào môn Giải tích và đề xuất 3 mục tiêu trong 30 phút..."
            : "Optional focus instructions: e.g. Prioritize Calculus and propose 3 goals for 30 minutes..."
        }
        className="w-full resize-none rounded-xl border px-3 py-2 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Tự chạy khi app mở & tự bù tối đa 1 lần nếu lỡ lịch lúc tắt máy."
            : "Runs while PageWise is open with automatic single catch-up on launch."}
        </span>
        <button
          type="submit"
          disabled={creating || !name.trim()}
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {creating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          <span>{isVi ? "Thêm lịch" : "Add schedule"}</span>
        </button>
      </div>
    </form>
  );
}

function ScheduleListRow({
  item,
  isVi,
  isBusy,
  onRunNow,
  onToggle,
  onDelete,
}: {
  item: ScheduledWorkflowDTO;
  isVi: boolean;
  isBusy: boolean;
  onRunNow: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-xs"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="font-semibold truncate">{item.name}</span>
          <span
            className="rounded-full px-2 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-muted)",
            }}
          >
            {item.scheduleExpr}
          </span>
        </div>
        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Chạy tiếp theo: " : "Next run: "}
          {new Date(item.nextRunAt).toLocaleString()}
          {item.lastRunAt ? ` · ${isVi ? "Lần cuối" : "Last"}: ${item.lastStatus}` : ""}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={isBusy}
          onClick={onRunNow}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-primary)] disabled:opacity-45"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
          title={isVi ? "Chạy thử ngay" : "Run now"}
        >
          {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
          <span>{isVi ? "Chạy ngay" : "Run"}</span>
        </button>
        <input
          type="checkbox"
          checked={item.enabled}
          disabled={isBusy}
          onChange={onToggle}
          className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
          aria-label={item.name}
        />
        <button
          type="button"
          disabled={isBusy}
          onClick={onDelete}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-primary)]"
          style={{ color: "var(--danger)" }}
          title={isVi ? "Xóa lịch" : "Delete schedule"}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ChatSettingsSchedulesTab({
  locale,
  onOpenSession,
}: ChatSettingsSchedulesTabProps) {
  const isVi = locale === "vi";
  const [items, setItems] = useState<ScheduledWorkflowDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState(
    isVi ? "Bản tin ôn tập mỗi sáng" : "Morning Study Briefing"
  );
  const [kind, setKind] = useState<ScheduledWorkflowKind>("daily_briefing");
  const [scheduleExpr, setScheduleExpr] = useState("daily@08:00");
  const [customPrompt, setCustomPrompt] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/chat/schedules");
      if (res.ok) {
        const data = (await res.json()) as { schedules?: ScheduledWorkflowDTO[] };
        setItems(data.schedules ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/chat/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          kind,
          scheduleExpr,
          customPrompt: customPrompt.trim(),
          locale,
          enabled: true,
        }),
      });
      if (res.ok) {
        setCustomPrompt("");
        await load();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (item: ScheduledWorkflowDTO) => {
    setBusyId(item.id);
    try {
      await fetch("/api/chat/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (item: ScheduledWorkflowDTO) => {
    setBusyId(item.id);
    setNotice(null);
    try {
      const res = await fetch("/api/chat/schedules/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runNowId: item.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ran?: Array<{ workflowId: string; sessionId: string }>;
        };
        await load();
        const sid = data.ran?.[0]?.sessionId;
        if (sid) {
          setNotice(
            isVi
              ? "Đã tạo bản tin mới trong danh sách Chat!"
              : "Created a fresh briefing session!"
          );
          if (onOpenSession) onOpenSession(sid);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await fetch(`/api/chat/schedules?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <CreateScheduleForm
        isVi={isVi}
        name={name}
        kind={kind}
        scheduleExpr={scheduleExpr}
        customPrompt={customPrompt}
        creating={creating}
        onNameChange={setName}
        onKindChange={setKind}
        onScheduleExprChange={setScheduleExpr}
        onCustomPromptChange={setCustomPrompt}
        onSubmit={(e) => void handleCreate(e)}
      />

      {notice && (
        <div
          className="rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          {notice}
        </div>
      )}

      <div className="space-y-2">
        {loading ? (
          <div className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Đang tải..." : "Loading..."}
          </div>
        ) : items.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-6 text-center text-xs"
            style={{ borderColor: "var(--border-strong)", color: "var(--text-muted)" }}
          >
            {isVi
              ? "Chưa có lịch tự động nào. Hãy tạo Bản tin ôn tập mỗi sáng để PageWise tự chuẩn bị kế hoạch học cho bạn."
              : "No scheduled workflows yet. Create a Morning Study Briefing so PageWise prepares your study plan automatically."}
          </div>
        ) : (
          items.map((item) => (
            <ScheduleListRow
              key={item.id}
              item={item}
              isVi={isVi}
              isBusy={busyId === item.id}
              onRunNow={() => void handleRunNow(item)}
              onToggle={() => void handleToggle(item)}
              onDelete={() => void handleDelete(item.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
