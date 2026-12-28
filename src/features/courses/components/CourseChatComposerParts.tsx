"use client";

import React from "react";
import {
  BookmarkCheck,
  Code2,
  CornerDownRight,
  Globe,
  ImagePlus,
  ListOrdered,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Wrench,
  X,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { ChatRuntimeOptions } from "@/features/chat";
import { courseCommands, mentionOptions } from "../course-commands";
import type { CourseDetail } from "../schemas";

export function ComposerAutocompletePopover({
  course,
  input,
  locale,
  mention,
  onSelectMention,
  onSelectCommand,
}: {
  course: CourseDetail;
  input: string;
  locale: "vi" | "en";
  mention: RegExpMatchArray | null;
  onSelectMention: (token: string) => void;
  onSelectCommand: (command: string) => void;
}) {
  return (
    <div
      className="absolute inset-x-3 bottom-full mb-1.5 z-30 max-h-56 overflow-y-auto rounded-2xl border p-1.5 shadow-xl"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)" }}
    >
      {mention
        ? mentionOptions(course, mention[1]).map((v) => (
            <button
              type="button"
              key={v.id}
              onClick={() => onSelectMention(v.token)}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <span className="truncate font-medium">
                {v.kind === "group" ? "▣ " : "▤ "}
                {v.label}
              </span>
              <span className="text-[10px] uppercase opacity-60 shrink-0" style={{ color: "var(--text-muted)" }}>
                {v.role}
              </span>
            </button>
          ))
        : courseCommands()
            .filter((c) => c.command.startsWith(input.toLowerCase()))
            .map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => onSelectCommand(c.command)}
                className="block w-full rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
                    {c.command}
                  </span>
                  <span className="font-medium">
                    {locale === "vi" ? c.labelVi : c.labelEn}
                  </span>
                </div>
                {(locale === "vi" ? c.descVi : c.descEn) && (
                  <div className="text-[11px] opacity-70 truncate mt-0.5">
                    {locale === "vi" ? c.descVi : c.descEn}
                  </div>
                )}
              </button>
            ))}
    </div>
  );
}

export function ComposerSelectionBar({
  tokens,
  options,
  imageDataUrl,
  onRemoveToken,
  onClearImage,
}: {
  tokens: string[];
  options: ReturnType<typeof mentionOptions>;
  imageDataUrl: string | null;
  onRemoveToken: (id: string) => void;
  onClearImage: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tokens.map((id) => (
        <button
          type="button"
          key={id}
          onClick={() => onRemoveToken(id)}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium max-w-[180px] cursor-pointer"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <span className="truncate">
            @{options.find((x) => x.id === id)?.label}
          </span>
          <X className="h-3 w-3 shrink-0" />
        </button>
      ))}
      {imageDataUrl && (
        <div
          className="relative inline-flex items-center rounded-xl border p-1"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <img src={imageDataUrl} alt="Preview" className="h-10 w-10 rounded-lg object-cover" />
          <button
            type="button"
            onClick={onClearImage}
            className="absolute -right-1.5 -top-1.5 rounded-full p-0.5 shadow cursor-pointer"
            style={{ backgroundColor: "var(--bg-elevated)", color: "var(--text-primary)" }}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}

export function ComposerActionBar({
  fileInputRef,
  onSelectImage,
  t,
  isDeep,
  onToggleDeep,
  saveDeep,
  onToggleSaveDeep,
  webEnabled,
  codeEnabled,
  toolsEnabled,
  onChangeRuntime,
  streaming,
  stop,
  locale = "vi",
  sttSupported = false,
  listening = false,
  onToggleListening,
  canSteer = false,
  onSteerOrQueue,
  canSubmit,
}: {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectImage: (file: File) => void;
  t: ReturnType<typeof useApp>["t"];
  isDeep: boolean;
  onToggleDeep: () => void;
  saveDeep: boolean;
  onToggleSaveDeep: () => void;
  webEnabled: boolean;
  codeEnabled: boolean;
  toolsEnabled: boolean;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
  streaming: boolean;
  stop: () => void;
  locale?: "vi" | "en";
  sttSupported?: boolean;
  listening?: boolean;
  onToggleListening?: () => void;
  canSteer?: boolean;
  onSteerOrQueue?: (mode: "auto" | "queue") => void;
  canSubmit: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 pb-2 pt-1">
      <div className="flex flex-wrap items-center gap-1">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectImage(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title={t("nbAttachImage")}
          className="inline-flex items-center justify-center rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <ImagePlus className="h-3.5 w-3.5" />
        </button>

        <ComposerChip active={isDeep} icon={<Sparkles className="h-3 w-3" />} label={t("nbDeep")} onClick={onToggleDeep} />
        {isDeep && (
          <ComposerChip
            active={saveDeep}
            icon={<BookmarkCheck className="h-3 w-3" />}
            label={t("nbDeepSave")}
            onClick={onToggleSaveDeep}
          />
        )}
        <ComposerChip
          active={webEnabled}
          icon={<Globe className="h-3 w-3" />}
          label={t("nbWeb")}
          onClick={() => onChangeRuntime({ webSearch: !webEnabled, urlContext: !webEnabled })}
        />
        <ComposerChip
          active={codeEnabled}
          icon={<Code2 className="h-3 w-3" />}
          label={t("nbCodeToggle")}
          onClick={() => onChangeRuntime({ codeExecution: !codeEnabled })}
        />
        <ComposerChip
          active={toolsEnabled}
          icon={<Wrench className="h-3 w-3" />}
          label={t("nbToolsToggle")}
          onClick={() => onChangeRuntime({ agenticTools: !toolsEnabled })}
        />
      </div>

      <div className="flex items-center gap-1.5">
        {sttSupported && onToggleListening && (
          <button
            type="button"
            onClick={onToggleListening}
            title={
              listening
                ? locale === "vi"
                  ? "Dừng nhập giọng nói"
                  : "Stop voice input"
                : locale === "vi"
                  ? "Nhập bằng giọng nói"
                  : "Voice input"
            }
            className="inline-flex items-center justify-center rounded-xl border px-2 py-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{
              backgroundColor: listening ? "var(--danger-soft)" : undefined,
              borderColor: listening ? "var(--danger)" : "var(--border-subtle)",
              color: listening ? "var(--danger)" : "var(--text-secondary)",
            }}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
        )}
        {streaming ? (
          <>
            {canSteer && onSteerOrQueue && (
              <>
                <button
                  type="button"
                  onClick={() => onSteerOrQueue("auto")}
                  title={
                    locale === "vi"
                      ? "Chỉnh hướng ngay ở bước tiếp theo (hoặc tự xếp hàng đợi)"
                      : "Steer next step (or auto-queue)"
                  }
                  className="inline-flex items-center justify-center rounded-xl px-2.5 py-1.5 font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
                >
                  <CornerDownRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSteerOrQueue("queue")}
                  title={locale === "vi" ? "Xếp vào hàng đợi" : "Add to queue"}
                  className="inline-flex items-center justify-center rounded-xl border px-2 py-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={stop}
              title={t("nbStop2")}
              className="inline-flex items-center justify-center rounded-xl px-2.5 py-1.5 font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          </>
        ) : (
          <button
            type="submit"
            disabled={!canSubmit}
            title={t("nbSend2")}
            className="inline-flex items-center justify-center rounded-xl px-2.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function ComposerChip({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors"
      style={{
        backgroundColor: active ? "var(--accent-soft)" : "transparent",
        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
        color: active ? "var(--accent)" : "var(--text-secondary)",
      }}
    >
      {icon}
      <span className="truncate max-w-[96px]">{label}</span>
    </button>
  );
}
