"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus, Pencil, Trash2, GraduationCap, Loader2, AlertCircle, X, Check, Lightbulb, Target,
  MessageCircle, Sparkles, ChevronDown, Pin, PanelRightOpen, ArrowUpRight, Terminal,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import { forkSessionToStandaloneApi } from "../fork-api";
import type { ChatProviderOption, ChatRuntimeOptions, ChatSessionItem } from "../schemas";
import { HarnessControlPopover } from "./HarnessControlPopover";
import { SessionPicker } from "./SessionPicker";

interface ChatSessionBarProps {
  sessions: ChatSessionItem[];
  activeSessionId: string;
  runningSessionIds?: Set<string>;
  artifactCount?: number;
  onOpenArtifacts?: () => void;
  sandboxOpen?: boolean;
  onOpenSandbox?: () => void;
  runtimeOptions?: ChatRuntimeOptions;
  onChangeRuntimeOptions?: (patch: Partial<ChatRuntimeOptions>) => void;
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

const TUTOR_MODE_SPECS = [
  { key: "general", labelKey: "tutorModeGeneral", icon: Sparkles },
  { key: "standard", labelKey: "tutorModeStandard", icon: MessageCircle },
  { key: "socratic", labelKey: "tutorModeSocratic", icon: GraduationCap },
  { key: "intuitive", labelKey: "tutorModeIntuitive", icon: Lightbulb },
  { key: "exam", labelKey: "tutorModeExam", icon: Target },
] as const;

type TranslateFn = ReturnType<typeof useApp>["t"];

function SessionRenameForm({
  editingTitle, savingTitle, titleInputRef, t, onEditingTitleChange, onCancelRename, onSaveRename,
}: {
  editingTitle: string;
  savingTitle: boolean;
  titleInputRef: React.RefObject<HTMLInputElement | null>;
  t: TranslateFn;
  onEditingTitleChange: (val: string) => void;
  onCancelRename: () => void;
  onSaveRename: () => void;
}) {
  return (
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
        {savingTitle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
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
  );
}

function DeleteSessionControl({
  confirmDelete, setConfirmDelete, locale, t, onDeleteSession,
}: {
  confirmDelete: boolean;
  setConfirmDelete: React.Dispatch<React.SetStateAction<boolean>>;
  locale: "vi" | "en";
  t: TranslateFn;
  onDeleteSession: () => void;
}) {
  if (confirmDelete) {
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            onDeleteSession();
          }}
          className="rounded-lg px-2 py-1 text-[10.5px] font-semibold cursor-pointer"
          style={{ backgroundColor: "var(--danger)", color: "#fff" }}
        >
          {locale === "vi" ? "Xóa?" : "Delete?"}
        </button>
        <button
          type="button"
          onClick={() => setConfirmDelete(false)}
          className="rounded-lg border p-1 cursor-pointer"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
          title={t("cancel")}
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }
  return (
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
  );
}

function TutorModeBar({
  tutorMode, t, onSelectTutorMode,
}: {
  tutorMode: TutorMode;
  t: TranslateFn;
  onSelectTutorMode: (mode: TutorMode) => void;
}) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto pw-chat-scroll-subtle pb-0.5">
      {TUTOR_MODE_SPECS.map((m) => {
        const Icon = m.icon;
        const active = tutorMode === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onSelectTutorMode(m.key)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: active ? "var(--accent-soft)" : "var(--bg-elevated)",
              borderColor: active ? "var(--accent)" : "var(--border-subtle)",
              color: active ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Icon className="h-3 w-3" />
            <span>{t(m.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ChatSessionBar({
  sessions,
  activeSessionId,
  runningSessionIds,
  artifactCount = 0,
  onOpenArtifacts,
  sandboxOpen = false,
  onOpenSandbox,
  runtimeOptions,
  onChangeRuntimeOptions,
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
  const router = useRouter();
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [forking, setForking] = useState(false);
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

  return (
    <div
      className="border-b px-3 py-2 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {isEditingTitle ? (
        <SessionRenameForm
          editingTitle={editingTitle}
          savingTitle={savingTitle}
          titleInputRef={titleInputRef}
          t={t}
          onEditingTitleChange={onEditingTitleChange}
          onCancelRename={onCancelRename}
          onSaveRename={onSaveRename}
        />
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
                  <Pin className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />
                )}
                {runningSessionIds?.has(activeSessionId) && (
                  <span
                    className="pw-thinking-dot inline-block h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span className="truncate">{activeSession?.title || t("chatNewSession")}</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </button>

            {pickerOpen && (
              <SessionPicker {...{
                searchQuery, setSearchQuery, locale, filteredSessions, activeSessionId,
                runningSessionIds, setPickerOpen, onSelectSession, onTogglePinSession,
              }} />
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
              <option value="">{t("taskAuto")}</option>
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
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              <AlertCircle className="h-3 w-3" />
              <span>{t("goToSettings")}</span>
            </Link>
          )}

          {runtimeOptions && onChangeRuntimeOptions && (
            <HarnessControlPopover compact runtimeOptions={runtimeOptions} locale={locale} onChangeRuntimeOptions={onChangeRuntimeOptions} />
          )}

          {onOpenSandbox && (
            <button
              type="button"
              onClick={onOpenSandbox}
              className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer hover:opacity-85 shrink-0"
              style={sandboxOpen ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" } : { backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              title="Sandbox"
              aria-label="Sandbox"
            >
              <Terminal className="h-3.5 w-3.5" />
            </button>
          )}

          {onOpenArtifacts && (
            <button
              type="button"
              onClick={onOpenArtifacts}
              className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer hover:opacity-85 shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={`${t("studioOpenPanel")} (${artifactCount})`}
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>{artifactCount || "Artifacts"}</span>
            </button>
          )}

          {activeSessionId && (
            <button
              type="button"
              disabled={forking}
              onClick={async () => {
                if (forking) return;
                setForking(true);
                try {
                  const res = await forkSessionToStandaloneApi({ sourceKind: "document", sourceSessionId: activeSessionId, locale });
                  router.push(`/chat?session=${encodeURIComponent(res.sessionId)}`);
                } finally { setForking(false); }
              }}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)", color: "var(--accent)" }}
              title={locale === "vi" ? "Tiếp tục trong Chat AI (giữ nguyên phiên tài liệu)" : "Continue in Standalone Chat (preserves original)"}
            >
              {forking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={onCreateSession}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            title={t("chatNewSession")}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          {sessions.length > 1 && (
            <DeleteSessionControl
              confirmDelete={confirmDelete}
              setConfirmDelete={setConfirmDelete}
              locale={locale}
              t={t}
              onDeleteSession={onDeleteSession}
            />
          )}
        </div>
      )}

      <TutorModeBar tutorMode={tutorMode} t={t} onSelectTutorMode={onSelectTutorMode} />
    </div>
  );
}
