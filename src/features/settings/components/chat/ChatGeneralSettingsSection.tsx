"use client";

import React from "react";
import { settingsRegistry } from "@/core";
import { getEffectiveKeybindings } from "../../appearance-keybindings-types";
import {
  Keyboard,
  PanelRight,
  Sparkles,
  Type,
  Volume2,
} from "lucide-react";
import type { AppSettingsValues } from "../../types";

export interface ChatGeneralSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

function SettingSwitchRow({
  icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-4 rounded-2xl border px-3.5 py-3 text-left transition-colors cursor-pointer hover:bg-[var(--bg-secondary)]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span
          className="mt-0.5 shrink-0"
          style={{ color: checked ? "var(--accent)" : "var(--text-muted)" }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {title}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {description}
          </div>
        </div>
      </div>

      <span
        className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
        style={{
          backgroundColor: checked ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
          style={{
            transform: checked ? "translateX(18px)" : "translateX(3px)",
          }}
        />
      </span>
    </button>
  );
}

export function ChatGeneralSettingsSection({
  appSettings,
  locale,
  onUpdate,
}: ChatGeneralSettingsSectionProps) {
  const isVi = locale === "vi";

  const reasoning = settingsRegistry.get("chatDefaultReasoningEffort");
  const shortcuts = [
    {
      keys: getEffectiveKeybindings(appSettings.keybindingsMap).toggleQuickChat,
      label: isVi ? "Mở/đóng khung Chat nhanh ở mọi trang" : "Toggle Quick Chat drawer anywhere",
    },
    {
      keys: appSettings.chatSendKey === "ctrl_enter" ? "Ctrl + Enter" : "Enter",
      label: isVi ? "Gửi tin nhắn" : "Send message",
    },
    {
      keys: appSettings.chatSendKey === "ctrl_enter" ? "Enter" : "Shift + Enter",
      label: isVi ? "Xuống dòng trong khung nhập" : "Insert new line",
    },
    {
      keys: "/",
      label: isVi ? "Mở menu Lệnh nhanh (Workflows)" : "Open Slash Commands (Workflows)",
    },
    {
      keys: "@",
      label: isVi ? "Đính kèm Tài liệu / Ghi chú / Khóa học" : "Attach Docs / Notes / Courses",
    },
    {
      keys: "Esc",
      label: isVi ? "Đóng hộp thoại / popover đang mở" : "Close active modal or popover",
    },
  ];

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Hành vi hội thoại" : "Conversation Behavior"}
        </div>

        {reasoning && (
          <label className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle p-3 text-sm">
            {isVi ? reasoning.labelVi : reasoning.labelEn}
            <select className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-2"
              value={appSettings.chatDefaultReasoningEffort}
              onChange={e => onUpdate({ chatDefaultReasoningEffort: e.target.value as AppSettingsValues["chatDefaultReasoningEffort"] }, { immediate: true })}>
              {reasoning.enumOptions?.map(o => <option key={o.value} value={o.value}>{isVi ? o.labelVi : o.labelEn}</option>)}
            </select>
          </label>
        )}
        <SettingSwitchRow
          icon={<Type className="h-4 w-4" />}
          title={isVi ? "Tự động đặt tiêu đề hội thoại" : "Auto-title conversations"}
          description={
            isVi
              ? "Tự sinh tiêu đề ngắn gọn từ câu hỏi đầu tiên thay vì giữ tên 'Cuộc trò chuyện mới'."
              : "Automatically name new chats from the first message."
          }
          checked={appSettings.chatAutoTitle}
          onChange={(v) => onUpdate({ chatAutoTitle: v }, { immediate: true })}
        />

        <SettingSwitchRow
          icon={<Sparkles className="h-4 w-4" />}
          title={isVi ? "Áp dụng Hồ sơ người học (Learner Profile)" : "Apply Learner Profile"}
          description={
            isVi
              ? "Chèn trình độ, phong cách giải thích và chỉ dẫn học tập của bạn vào ngữ cảnh chat."
              : "Inject your learner level, explanation style, and study instructions into chat context."
          }
          checked={appSettings.chatUseLearnerProfile}
          onChange={(v) =>
            onUpdate({ chatUseLearnerProfile: v }, { immediate: true })
          }
        />

        <SettingSwitchRow
          icon={<PanelRight className="h-4 w-4" />}
          title={isVi ? "Tự động mở khung Artifacts" : "Auto-open Artifacts pane"}
          description={
            isVi
              ? "Tự mở bảng chia đôi bên phải khi AI tạo ra HTML, SVG hoặc sơ đồ Mermaid mới."
              : "Automatically open the right split-pane when AI generates an HTML, SVG, or Mermaid artifact."
          }
          checked={appSettings.chatAutoOpenArtifacts}
          onChange={(v) =>
            onUpdate({ chatAutoOpenArtifacts: v }, { immediate: true })
          }
        />
      </section>

      <section className="space-y-2.5">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Nhập liệu" : "Input"}
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Keyboard className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Phím gửi tin nhắn" : "Send Message Key"}</span>
          </div>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl p-1 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {(
              [
                { id: "enter", label: "Enter" },
                { id: "ctrl_enter", label: "Ctrl + Enter" },
              ] as const
            ).map((opt) => {
              const active = appSettings.chatSendKey === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdate({ chatSendKey: opt.id }, { immediate: true })
                  }
                  className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="space-y-2.5">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Giọng nói (Voice I/O)" : "Voice I/O"}
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-3"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Volume2 className="h-3.5 w-3.5 opacity-75" />
                <span>{isVi ? "Tốc độ đọc phản hồi (TTS)" : "TTS Playback Speed"}</span>
              </span>
              <span
                className="font-mono text-xs font-semibold"
                style={{ color: "var(--accent)" }}
              >
                {appSettings.chatTtsRate.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={2.0}
              step={0.05}
              value={appSettings.chatTtsRate}
              onChange={(e) =>
                onUpdate({ chatTtsRate: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
            <div
              className="flex justify-between text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>0.75x</span>
              <span>1.0x</span>
              <span>1.5x</span>
              <span>2.0x</span>
            </div>
          </div>
        </div>

        <SettingSwitchRow
          icon={<Volume2 className="h-4 w-4" />}
          title={isVi ? "Tự động đọc phản hồi AI" : "Auto-read AI replies"}
          description={
            isVi
              ? "Tự động phát giọng nói (Text-to-Speech) ngay khi AI hoàn tất câu trả lời."
              : "Automatically speak assistant replies using browser Text-to-Speech when streaming finishes."
          }
          checked={appSettings.chatAutoReadReplies}
          onChange={(v) =>
            onUpdate({ chatAutoReadReplies: v }, { immediate: true })
          }
        />
      </section>

      <section className="space-y-2">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Phím tắt nhanh" : "Keyboard Shortcuts"}
        </div>
        <div
          className="rounded-2xl border divide-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {shortcuts.map((s) => (
            <div
              key={s.keys}
              className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span style={{ color: "var(--text-secondary)" }}>{s.label}</span>
              <kbd
                className="rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-semibold shrink-0"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
