"use client";

import React from "react";
import { Activity, Bug, Clock, Database } from "lucide-react";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";
import { MissionControlTraceTab } from "../MissionControlTraceTab";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

interface ChatSettingsTracesTabProps {
  locale: "vi" | "en";
  activeSessionId?: string | null;
  activeProvider?: ProviderRow | null;
  appSettings: AppSettingsValues;
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onNavigateExternal?: () => void;
}

export function ChatSettingsTracesTab({
  locale,
  activeSessionId,
  activeProvider,
  appSettings,
  onUpdateSettings,
  onNavigateExternal,
}: ChatSettingsTracesTabProps) {
  const isVi = locale === "vi";

  return (
    <div className="space-y-5">
      {/* Diagnostics & Payload Logging Controls */}
      <section className="space-y-2.5">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Bug className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{isVi ? "Cấu hình Nhật ký & Gỡ lỗi AI" : "AI Diagnostics & Payload Logging"}</span>
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-3"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() =>
              onUpdateSettings(
                { diagDebugPayloadLogging: !appSettings.diagDebugPayloadLogging },
                { immediate: true }
              )
            }
            className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                {isVi
                  ? "Ghi nhật ký payload gỡ lỗi chi tiết (Debug Payload Logging)"
                  : "Debug Payload Logging"}
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                {isVi
                  ? "Lưu thông tin request/response đã ẩn khóa bí mật để kiểm tra lỗi prompt, tool call và schema JSON."
                  : "Record secret-redacted request/response diagnostics for debugging prompts, tool calls, and JSON schemas."}
              </p>
            </div>
            <span
              className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
              style={{
                backgroundColor: appSettings.diagDebugPayloadLogging
                  ? "var(--accent)"
                  : "var(--border-strong)",
              }}
            >
              <span
                className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
                style={{
                  transform: appSettings.diagDebugPayloadLogging
                    ? "translateX(18px)"
                    : "translateX(3px)",
                }}
              />
            </span>
          </button>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <label className="space-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 opacity-75" />
                <span>{isVi ? "Số ngày lưu nhật ký (1–90)" : "Log retention days (1–90)"}</span>
              </span>
              <input
                type="number"
                min={1}
                max={90}
                value={appSettings.diagLogRetentionDays}
                onChange={(e) =>
                  onUpdateSettings(
                    {
                      diagLogRetentionDays: Math.max(
                        1,
                        Math.min(90, Math.trunc(Number(e.target.value) || 7))
                      ),
                    },
                    { immediate: true }
                  )
                }
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Database className="h-3.5 w-3.5 opacity-75" />
                <span>{isVi ? "Số bản ghi tối đa (50–5000)" : "Max log entries (50–5000)"}</span>
              </span>
              <input
                type="number"
                min={50}
                max={5000}
                step={50}
                value={appSettings.diagLogMaxEntries}
                onChange={(e) =>
                  onUpdateSettings(
                    {
                      diagLogMaxEntries: Math.max(
                        50,
                        Math.min(5000, Math.trunc(Number(e.target.value) || 500))
                      ),
                    },
                    { immediate: true }
                  )
                }
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </label>
          </div>
        </div>
      </section>

      {/* Live Session Execution Traces */}
      <section className="space-y-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Activity className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{isVi ? "Dấu vết thực thi phiên hiện tại (Agent Traces)" : "Active Session Agent Traces"}</span>
        </div>

        <div
          className="rounded-2xl border overflow-hidden"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          {activeSessionId ? (
            <MissionControlTraceTab
              sessionId={activeSessionId}
              contextWindow={activeProvider?.options?.contextWindow ?? null}
              locale={locale}
            />
          ) : (
            <p className="p-5 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {isVi
                ? "Mở một cuộc trò chuyện đã có tin nhắn để xem biểu đồ bước chạy (waterfall), cache hit và chi phí từng lượt."
                : "Open an active conversation to inspect per-step latency waterfalls, cache hits, and turn costs."}
            </p>
          )}
        </div>
      </section>

      <ExternalSettingsLinkBar
        locale={locale}
        activeSessionId={activeSessionId}
        currentChatTab="traces"
        onNavigate={onNavigateExternal}
        links={[
          { tab: "diagnostics", labelVi: "Mở toàn bộ Diagnostics & Logs", labelEn: "Full Diagnostics & Logs" },
          { tab: "json-editor", labelVi: "JSON Editor & Profiles", labelEn: "JSON Editor & Profiles" },
        ]}
      />
    </div>
  );
}
