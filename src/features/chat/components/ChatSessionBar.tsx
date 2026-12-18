"use client";

import React from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  GraduationCap,
  Loader2,
  AlertCircle,
  X,
  Check,
  Lightbulb,
  Target,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import type { ChatProviderOption, ChatSessionItem } from "../schemas";

interface ChatSessionBarProps {
  sessions: ChatSessionItem[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  providers: ChatProviderOption[];
  selectedProviderId: string;
  onSelectProvider: (id: string) => void;
  tutorMode: TutorMode;
  onSelectTutorMode: (mode: TutorMode) => void;
  isEditingTitle: boolean;
  editingTitle: string;
  savingTitle: boolean;
  titleInputRef: React.RefObject<HTMLInputElement | null>;
  onEditingTitleChange: (val: string) => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: () => void;
  onCreateSession: () => void;
  onDeleteSession: () => void;
}

export function ChatSessionBar({
  sessions,
  activeSessionId,
  onSelectSession,
  providers,
  selectedProviderId,
  onSelectProvider,
  tutorMode,
  onSelectTutorMode,
  isEditingTitle,
  editingTitle,
  savingTitle,
  titleInputRef,
  onEditingTitleChange,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onCreateSession,
  onDeleteSession,
}: ChatSessionBarProps) {
  const { t } = useApp();
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const tutorModes: Array<{
    key: TutorMode;
    label: string;
    icon: typeof MessageCircle;
  }> = [
    { key: "general", label: t("tutorModeGeneral"), icon: Sparkles },
    { key: "standard", label: t("tutorModeStandard"), icon: MessageCircle },
    { key: "socratic", label: t("tutorModeSocratic"), icon: GraduationCap },
    { key: "intuitive", label: t("tutorModeIntuitive"), icon: Lightbulb },
    { key: "exam", label: t("tutorModeExam"), icon: Target },
  ];

  return (
    <div
      className="border-b px-3 py-2 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {isEditingTitle ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveRename();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            ref={titleInputRef}
            type="text"
            value={editingTitle}
            onChange={(e) => onEditingTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onCancelRename();
              }
            }}
            maxLength={200}
            disabled={savingTitle}
            placeholder={t("chatRenamePlaceholder")}
            aria-label={t("chatRenameSession")}
            className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            disabled={savingTitle || !editingTitle.trim()}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
            title={t("save")}
            aria-label={t("save")}
          >
            {savingTitle ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onCancelRename}
            disabled={savingTitle}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("cancel")}
            aria-label={t("cancel")}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-1.5">
          <select
            value={activeSessionId}
            onChange={(e) => onSelectSession(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs outline-none truncate"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onStartRename}
            disabled={!activeSession}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("chatRenameSession")}
            aria-label={t("chatRenameSession")}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          {providers.length > 0 ? (
            <select
              value={selectedProviderId}
              onChange={(e) => onSelectProvider(e.target.value)}
              className="max-w-[140px] rounded-lg border px-2 py-1 text-[11px] font-mono outline-none truncate"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium shrink-0"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <AlertCircle className="h-3 w-3" />
              <span>{t("goToSettings")}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onCreateSession}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            title={t("chatNewSession")}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          {sessions.length > 1 && (
            <button
              type="button"
              onClick={onDeleteSession}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
              title={t("delete")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 4 Tutor Modes */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {tutorModes.map((m) => {
          const Icon = m.icon;
          const active = tutorMode === m.key;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => onSelectTutorMode(m.key)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: active
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3 w-3" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
