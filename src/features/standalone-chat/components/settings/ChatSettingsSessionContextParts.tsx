"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  Loader2,
  Minimize2,
  Sparkles,
} from "lucide-react";
import { WORKSPACE_DOMAIN_CATALOG, type WorkspaceDomainId } from "@/core";
import { ContextInspectorSection } from "@/features/chat";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";

export function SessionWorkspaceDomainsGrid({
  isVi,
  disabledSet,
  disabled,
  onToggleDomain,
  onEnableAll,
}: {
  isVi: boolean;
  disabledSet: Set<WorkspaceDomainId>;
  disabled?: boolean;
  onToggleDomain: (id: WorkspaceDomainId) => void;
  onEnableAll?: () => void;
}) {
  const enabledCount = WORKSPACE_DOMAIN_CATALOG.length - disabledSet.size;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Cpu className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {isVi
              ? `Nhóm công cụ Workspace (${enabledCount}/${WORKSPACE_DOMAIN_CATALOG.length})`
              : `Workspace Domain Packs (${enabledCount}/${WORKSPACE_DOMAIN_CATALOG.length})`}
          </span>
        </div>
        {disabledSet.size > 0 && onEnableAll && (
          <button
            type="button"
            onClick={onEnableAll}
            className="text-[11px] font-medium cursor-pointer hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {isVi ? "Bật tất cả" : "Enable all"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {WORKSPACE_DOMAIN_CATALOG.map((dom) => {
          const enabled = !disabledSet.has(dom.id);
          return (
            <button
              key={dom.id}
              type="button"
              disabled={disabled}
              onClick={() => onToggleDomain(dom.id)}
              className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
              style={{
                backgroundColor: enabled ? "var(--bg-primary)" : "var(--bg-secondary)",
                borderColor: enabled ? "var(--border-subtle)" : "transparent",
                opacity: enabled ? 1 : 0.6,
              }}
            >
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold truncate">
                  {isVi ? dom.labelVi : dom.labelEn}
                </div>
                <div className="text-[10px] line-clamp-1" style={{ color: "var(--text-muted)" }}>
                  {isVi ? dom.descVi : dom.descEn}
                </div>
              </div>
              <span
                className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border"
                style={{
                  backgroundColor: enabled ? "var(--accent)" : "transparent",
                  borderColor: enabled ? "var(--accent)" : "var(--border-strong)",
                  color: "var(--accent-foreground)",
                }}
              >
                {enabled && <Check className="h-3 w-3" />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function SessionContextCompactionCard({
  locale,
  activeSessionId,
  activeProvider,
}: {
  locale: "vi" | "en";
  activeSessionId?: string | null;
  activeProvider?: ProviderRow | null;
}) {
  const isVi = locale === "vi";
  const [compactFocus, setCompactFocus] = useState("");
  const [compacting, setCompacting] = useState(false);
  const [compactResult, setCompactResult] = useState<string | null>(null);
  const [inspectorRev, setInspectorRev] = useState(0);

  const handleCompactNow = async () => {
    if (!activeSessionId || compacting) return;
    setCompacting(true);
    setCompactResult(null);
    try {
      const res = await fetch("/api/chat/sessions/compact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSessionId,
          locale,
          focus: compactFocus.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        didCompact?: boolean;
        retainedMessages?: number;
        error?: string;
      };
      if (!res.ok) {
        setCompactResult(
          data.error || (isVi ? "Không thể nén ngữ cảnh." : "Compaction failed.")
        );
      } else if (!data.didCompact) {
        setCompactResult(
          isVi
            ? "Phiên chưa đủ dài (≤ 4 tin nhắn) nên chưa cần nén."
            : "Conversation is still short (≤ 4 messages); no compaction needed."
        );
      } else {
        setCompactFocus("");
        setInspectorRev((n) => n + 1);
        setCompactResult(
          isVi
            ? `Đã nén thành công (giữ ${data.retainedMessages ?? 4} tin gần nhất).`
            : `Compacted successfully (retained ${data.retainedMessages ?? 4} recent messages).`
        );
      }
    } catch {
      setCompactResult(
        isVi ? "Lỗi mạng khi nén ngữ cảnh." : "Network error while compacting."
      );
    } finally {
      setCompacting(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div
        className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        <Minimize2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span>
          {isVi ? "Ngân sách Ngữ cảnh & Nén hội thoại" : "Context Budget & Manual Compaction"}
        </span>
      </div>

      <div
        className="rounded-2xl border p-3.5 space-y-3"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        {activeSessionId ? (
          <>
            <ContextInspectorSection
              key={`${activeSessionId}-${inspectorRev}`}
              sessionId={activeSessionId}
              contextWindow={activeProvider?.options?.contextWindow ?? null}
              locale={locale}
            />
            <div
              className="flex flex-wrap items-center gap-2 pt-2 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <input
                type="text"
                value={compactFocus}
                onChange={(e) => setCompactFocus(e.target.value)}
                placeholder={
                  isVi
                    ? "Trọng tâm cần giữ khi nén (tùy chọn, vd: giữ lại các quyết định API)..."
                    : "Optional focus to preserve during compaction (e.g. keep API decisions)..."
                }
                className="flex-1 min-w-[200px] rounded-xl border px-3 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <button
                type="button"
                disabled={compacting}
                onClick={() => void handleCompactNow()}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {compacting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Minimize2 className="h-3.5 w-3.5" />
                )}
                <span>{isVi ? "Nén ngữ cảnh ngay" : "Compact context now"}</span>
              </button>
            </div>
            {compactResult && (
              <p className="text-[11px]" style={{ color: "var(--accent)" }}>
                {compactResult}
              </p>
            )}
          </>
        ) : (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Gửi tin nhắn đầu tiên để xem phân bổ token chi tiết và kích hoạt nén ngữ cảnh cho phiên này."
              : "Send a first message to inspect live token breakdown and trigger manual compaction."}
          </p>
        )}
      </div>
    </section>
  );
}

export function EffectivePromptStackInspector({
  locale,
  appSettings,
  activeAssistant,
  activeProject,
  customSystemPrompt,
}: {
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  activeAssistant?: ChatAssistantItem | null;
  activeProject?: ChatProjectItem | null;
  customSystemPrompt: string;
}) {
  const isVi = locale === "vi";
  const [stackOpen, setStackOpen] = useState(false);

  const activeRules = useMemo(
    () => appSettings.chatCustomRules.filter((r) => r.enabled && r.content.trim()),
    [appSettings.chatCustomRules]
  );
  const activeMemories = useMemo(
    () => appSettings.chatMemoryItems.filter((m) => m.enabled),
    [appSettings.chatMemoryItems]
  );

  const promptStackLayers = useMemo(
    () => [
      {
        id: "global",
        label: "1. Global System Prompt",
        active: Boolean(appSettings.chatGlobalSystemPrompt.trim()),
        preview: appSettings.chatGlobalSystemPrompt.trim(),
      },
      {
        id: "rules",
        label: `${isVi ? "2. Quy tắc tùy chỉnh" : "2. Custom Rules"} (${activeRules.length})`,
        active: activeRules.length > 0,
        preview: activeRules.map((r) => `• ${r.title}: ${r.content}`).join("\n"),
      },
      {
        id: "assistant",
        label: `${isVi ? "3. Trợ lý AI" : "3. Assistant"} (${activeAssistant?.name ?? "Default"})`,
        active: Boolean(activeAssistant?.systemPrompt?.trim()),
        preview: activeAssistant?.systemPrompt?.trim() ?? "",
      },
      {
        id: "project",
        label: `${isVi ? "4. Dự án" : "4. Project"} (${activeProject?.name ?? (isVi ? "Không" : "None")})`,
        active: Boolean(activeProject?.systemPrompt?.trim()),
        preview: activeProject?.systemPrompt?.trim() ?? "",
      },
      {
        id: "session",
        label: isVi ? "5. System Prompt phiên hiện tại" : "5. Active Session Override",
        active: Boolean(customSystemPrompt.trim()),
        preview: customSystemPrompt.trim(),
      },
      {
        id: "memory",
        label: isVi ? "6. Bộ nhớ AI & Hồ sơ học tập" : "6. AI Memory & Learner Profile",
        active: activeMemories.length > 0 || appSettings.chatUseLearnerProfile,
        preview: [
          activeMemories.length > 0
            ? `${activeMemories.length} ${isVi ? "mục bộ nhớ bật" : "enabled memory items"}`
            : "",
          appSettings.chatUseLearnerProfile
            ? isVi
              ? `Hồ sơ người học: ${appSettings.learnerLevel} · ${appSettings.explanationStyle}`
              : `Learner Profile: ${appSettings.learnerLevel} · ${appSettings.explanationStyle}`
            : "",
        ]
          .filter(Boolean)
          .join(" | "),
      },
    ],
    [activeAssistant, activeMemories.length, activeProject, activeRules, appSettings, customSystemPrompt, isVi]
  );

  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={() => setStackOpen((v) => !v)}
        className="w-full flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold">
          <Eye className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {isVi
              ? "Kiểm tra Prompt Stack đang áp dụng (6 lớp xếp chồng)"
              : "Inspect Effective Prompt Stack (6 Stacked Layers)"}
          </span>
        </span>
        {stackOpen ? (
          <ChevronDown className="h-4 w-4 opacity-70" />
        ) : (
          <ChevronRight className="h-4 w-4 opacity-70" />
        )}
      </button>

      {stackOpen && (
        <div className="space-y-2">
          {promptStackLayers.map((layer) => (
            <div
              key={layer.id}
              className="rounded-xl border px-3 py-2 text-xs space-y-1"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: layer.active ? "var(--accent)" : "var(--border-subtle)",
                opacity: layer.active ? 1 : 0.65,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold flex items-center gap-1.5">
                  <Sparkles
                    className="h-3 w-3"
                    style={{ color: layer.active ? "var(--accent)" : "var(--text-muted)" }}
                  />
                  <span>{layer.label}</span>
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: layer.active ? "var(--accent-soft)" : "var(--bg-secondary)",
                    color: layer.active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {layer.active ? (isVi ? "Đang nạp" : "Active") : isVi ? "Trống" : "Empty"}
                </span>
              </div>
              {layer.preview && (
                <pre
                  className="whitespace-pre-wrap break-words font-mono text-[10.5px] max-h-28 overflow-y-auto pw-chat-scroll-subtle rounded-lg p-2"
                  style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" }}
                >
                  {layer.preview}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
