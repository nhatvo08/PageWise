"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  ChevronDown,
  Pin,
  Search,
  PanelRightOpen,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import type { ChatProviderOption, ChatSessionItem } from "../schemas";

interface ChatSessionBarProps {
  sessions: ChatSessionItem[];
  activeSessionId: string;
  runningSessionIds?: Set<string>;
  artifactCount?: number;
  onOpenArtifacts?: () => void;
  onSelectSession: (id: string) => void;
  onTogglePinSession?: (sessionId: string, pinned: boolean) => void;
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
  runningSessionIds,
  artifactCount = 0,
  onOpenArtifacts,
  onSelectSession,
  onTogglePinSession,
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
  const { t, locale } = useApp();
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setConfirmDelete(false);
  }, [activeSessionId]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? sessions.filter((s) => s.title.toLowerCase().includes(q))
      : sessions;
    return [...list].sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
  }, [searchQuery, sessions]);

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
          <div ref={pickerRef} className="relative flex-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setPickerOpen((v) => !v);
              }}
              className="flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: pickerOpen ? "var(--accent)" : "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {activeSession?.isPinned && (
                  <Pin
                    className="h-3 w-3 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                {runningSessionIds?.has(activeSessionId) && (
                  <span
                    className="pw-thinking-dot inline-block h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span className="truncate">
                  {activeSession?.title || t("chatNewSession")}
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </button>

            {pickerOpen && (
              <div
                className="absolute left-0 right-0 top-full mt-1.5 z-40 min-w-[230px] rounded-xl border shadow-xl overflow-hidden text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div
                  className="flex items-center gap-1.5 border-b px-2.5 py-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      locale === "vi" ? "Tìm phiên chat..." : "Search chats..."
                    }
                    className="w-full bg-transparent text-xs outline-none"
                    autoFocus
                  />
                </div>
                <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
                  {filteredSessions.length === 0 ? (
                    <div
                      className="px-2.5 py-3 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {locale === "vi"
                        ? "Không tìm thấy phiên nào"
                        : "No matching chats"}
                    </div>
                  ) : (
                    filteredSessions.map((s) => {
                      const isActive = s.id === activeSessionId;
                      const isRunning = runningSessionIds?.has(s.id);
                      return (
                        <div
                          key={s.id}
                          className="flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPickerOpen(false);
                              onSelectSession(s.id);
                            }}
                            className="flex flex-1 min-w-0 items-center gap-1.5 text-left cursor-pointer"
                            style={{
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {isRunning && (
                              <span
                                className="pw-thinking-dot inline-block h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: "var(--accent)" }}
                              />
                            )}
                            <span className="truncate font-medium">
                              {s.title}
                            </span>
                          </button>
                          {onTogglePinSession && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePinSession(s.id, !s.isPinned);
                              }}
                              className="rounded p-1 cursor-pointer opacity-65 hover:opacity-100 shrink-0"
                              style={
                                s.isPinned
                                  ? { color: "var(--accent)", opacity: 1 }
                                  : { color: "var(--text-muted)" }
                              }
                              title={
                                s.isPinned
                                  ? locale === "vi"
                                    ? "Bỏ ghim"
                                    : "Unpin"
                                  : locale === "vi"
                                    ? "Ghim lên đầu"
                                    : "Pin to top"
                              }
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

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
              className="max-w-[132px] rounded-lg border px-2 py-1 text-[11px] font-mono outline-none truncate"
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

          {artifactCount > 0 && onOpenArtifacts && (
            <button
              type="button"
              onClick={onOpenArtifacts}
              className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer hover:opacity-85 shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={
                locale === "vi"
                  ? `Mở ngăn Artifacts (${artifactCount})`
                  : `Open Artifacts drawer (${artifactCount})`
              }
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>{artifactCount}</span>
            </button>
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

          {sessions.length > 1 &&
            (confirmDelete ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDeleteSession();
                  }}
                  className="rounded-lg px-2 py-1 text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--danger)",
                    color: "#fff",
                  }}
                >
                  {locale === "vi" ? "Xóa?" : "Delete?"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border p-1 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                  title={t("cancel")}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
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
            ))}
        </div>
      )}

      {/* Tutor Modes */}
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
