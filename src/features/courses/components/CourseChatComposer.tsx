"use client";

import React, { useRef, useState } from "react";
import {
  BookmarkCheck,
  Code2,
  Globe,
  ImagePlus,
  Send,
  Sparkles,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatRuntimeOptions } from "@/features/chat";
import {
  courseCommands,
  mentionOptions,
  mentionedIds,
  parseCourseCommand,
} from "../course-commands";
import type { CourseDetail } from "../schemas";

export interface TurnOptions {
  ids?: string[];
  deep: boolean;
  web: boolean;
  save: boolean;
  imageDataUrl?: string | null;
}

interface CourseChatComposerProps {
  course: CourseDetail;
  input: string;
  setInput: (v: string) => void;
  sendMessage: (s?: string, options?: TurnOptions) => Promise<void>;
  streaming: boolean;
  stop: () => void;
  runtimeOptions: ChatRuntimeOptions;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
}

export function CourseChatComposer({
  course,
  input,
  setInput,
  sendMessage,
  streaming,
  stop,
  runtimeOptions,
  onChangeRuntime,
}: CourseChatComposerProps) {
  const { t, locale } = useApp();
  const [tokens, setTokens] = useState<string[]>([]);
  const [deep, setDeep] = useState(false);
  const [saveDeep, setSaveDeep] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mention = input.match(/(?:^|\s)@([^@]*)$/);
  const slash = /^\/[\w-]*$/.test(input);
  const cmd = parseCourseCommand(input, locale);
  const isDeep = deep || cmd.deep;
  const webEnabled = Boolean(runtimeOptions.webSearch);
  const codeEnabled = Boolean(runtimeOptions.codeExecution);
  const toolsEnabled = runtimeOptions.agenticTools !== false;
  const options = mentionOptions(course, "");

  const readImageFile = (file: File) => {
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imgItem = items.find((i) => i.type.startsWith("image/"));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        readImageFile(file);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (streaming || !input.trim()) return;
    const payloadImage = imageDataUrl;
    setImageDataUrl(null);
    void sendMessage(cmd.message.slice(0, 8000), {
      ids: tokens.length ? mentionedIds(course, tokens) : undefined,
      deep: isDeep,
      web: webEnabled,
      save: saveDeep,
      imageDataUrl: payloadImage,
    });
    setTokens([]);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative border-t p-2.5 sm:p-3 text-xs space-y-2"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-elevated)",
      }}
    >
      {/* @Mention & /Command Autocomplete Popover */}
      {(mention || slash) && (
        <div
          className="absolute inset-x-3 bottom-full mb-1.5 z-30 max-h-56 overflow-y-auto rounded-2xl border p-1.5 shadow-xl"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          {mention
            ? mentionOptions(course, mention[1]).map((v) => (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => {
                    setTokens((prev) => [...new Set([...prev, v.token])]);
                    setInput(input.slice(0, input.lastIndexOf("@")));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <span className="truncate font-medium">
                    {v.kind === "group" ? "▣ " : "▤ "}
                    {v.label}
                  </span>
                  <span
                    className="text-[10px] uppercase opacity-60 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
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
                    onClick={() => setInput(c.command + " ")}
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
      )}

      {/* Selected @mention tokens & image preview */}
      {(tokens.length > 0 || imageDataUrl) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {tokens.map((id) => (
            <button
              type="button"
              key={id}
              onClick={() => setTokens((prev) => prev.filter((x) => x !== id))}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium max-w-[180px] cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt="Preview"
                className="h-10 w-10 rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() => setImageDataUrl(null)}
                className="absolute -right-1.5 -top-1.5 rounded-full p-0.5 shadow cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-primary)",
                }}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tier 1: Clean Rounded Input Canvas */}
      <div
        className="rounded-2xl border transition-colors focus-within:border-[var(--accent)]"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <textarea
          rows={2}
          maxLength={8000}
          value={input}
          onPaste={handlePaste}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={t("nbAsk2")}
          className="block w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-[13px] leading-relaxed outline-none max-h-40"
        />

        {/* Tier 2: Compact Progressive-Disclosure Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 pb-2 pt-1">
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readImageFile(file);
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

            <ComposerChip
              active={isDeep}
              icon={<Sparkles className="h-3 w-3" />}
              label={t("nbDeep")}
              onClick={() => setDeep((v) => !v)}
            />
            {isDeep && (
              <ComposerChip
                active={saveDeep}
                icon={<BookmarkCheck className="h-3 w-3" />}
                label={t("nbDeepSave")}
                onClick={() => setSaveDeep((v) => !v)}
              />
            )}
            <ComposerChip
              active={webEnabled}
              icon={<Globe className="h-3 w-3" />}
              label={t("nbWeb")}
              onClick={() =>
                onChangeRuntime({ webSearch: !webEnabled, urlContext: !webEnabled })
              }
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
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                title={t("nbStop2")}
                className="inline-flex items-center justify-center rounded-xl px-2.5 py-1.5 font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || !course.documents.length}
                title={t("nbSend2")}
                className="inline-flex items-center justify-center rounded-xl px-2.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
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
