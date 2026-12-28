"use client";

import React, { useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  ChatQueueBar,
  useChatQueueAndSteer,
  useVoiceIO,
  type ChatRuntimeOptions,
} from "@/features/chat";
import { mentionOptions, mentionedIds, parseCourseCommand } from "../course-commands";
import type { CourseDetail } from "../schemas";
import {
  ComposerActionBar,
  ComposerAutocompletePopover,
  ComposerSelectionBar,
} from "./CourseChatComposerParts";

export interface TurnOptions {
  ids?: string[];
  deep: boolean;
  web: boolean;
  save: boolean;
  imageDataUrl?: string | null;
}

interface CourseChatComposerProps {
  sessionId?: string | null;
  course: CourseDetail;
  input: string;
  setInput: (v: string) => void;
  sendMessage: (s?: string, options?: TurnOptions) => Promise<void>;
  streaming: boolean;
  stop: () => void;
  runtimeOptions: ChatRuntimeOptions;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
}

function readComposerImageFile(file: File, onLoaded: (url: string) => void) {
  if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") onLoaded(reader.result);
  };
  reader.readAsDataURL(file);
}

export function CourseChatComposer({
  sessionId = null,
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

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imgItem = items.find((i) => i.type.startsWith("image/"));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        readComposerImageFile(file, setImageDataUrl);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    if (streaming) {
      const text = input.trim();
      setInput("");
      void queueCtrl.submitWhileStreaming(text, "auto");
      return;
    }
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

  const queueCtrl = useChatQueueAndSteer({
    sessionId,
    streaming,
    onSendQueued: (queuedText) => {
      void sendMessage(queuedText.slice(0, 8000), {
        deep: isDeep,
        web: webEnabled,
        save: saveDeep,
      });
    },
    onStop: stop,
  });

  const voice = useVoiceIO({
    locale,
    onTranscript: (chunk) => {
      setInput(input.trim() ? `${input.trim()} ${chunk}` : chunk);
    },
  });

  const handleSteerOrQueue = (mode: "auto" | "queue") => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    void queueCtrl.submitWhileStreaming(text, mode);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative border-t p-2.5 sm:p-3 text-xs space-y-2"
      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-elevated)" }}
    >
      {(mention || slash) && (
        <ComposerAutocompletePopover
          course={course}
          input={input}
          locale={locale}
          mention={mention}
          onSelectMention={(token) => {
            setTokens((prev) => [...new Set([...prev, token])]);
            setInput(input.slice(0, input.lastIndexOf("@")));
          }}
          onSelectCommand={(cmdText) => setInput(cmdText + " ")}
        />
      )}

      {(tokens.length > 0 || imageDataUrl) && (
        <ComposerSelectionBar
          tokens={tokens}
          options={options}
          imageDataUrl={imageDataUrl}
          onRemoveToken={(id) => setTokens((prev) => prev.filter((x) => x !== id))}
          onClearImage={() => setImageDataUrl(null)}
        />
      )}

      <ChatQueueBar
        queue={queueCtrl.queue}
        lastSteeredNotice={queueCtrl.lastSteeredNotice}
        locale={locale}
        onEdit={queueCtrl.editQueued}
        onRemove={queueCtrl.removeQueued}
        onSendNow={queueCtrl.sendQueuedNow}
        onClearAll={queueCtrl.clearQueue}
      />

      <div
        className="rounded-2xl border transition-colors focus-within:border-[var(--accent)]"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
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
              if (streaming && input.trim()) {
                handleSteerOrQueue(e.altKey ? "queue" : "auto");
                return;
              }
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={t("nbAsk2")}
          className="block w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-[13px] leading-relaxed outline-none max-h-40"
        />
        <ComposerActionBar
          fileInputRef={fileInputRef}
          onSelectImage={(file) => readComposerImageFile(file, setImageDataUrl)}
          t={t}
          isDeep={isDeep}
          onToggleDeep={() => setDeep((v) => !v)}
          saveDeep={saveDeep}
          onToggleSaveDeep={() => setSaveDeep((v) => !v)}
          webEnabled={webEnabled}
          codeEnabled={codeEnabled}
          toolsEnabled={toolsEnabled}
          onChangeRuntime={onChangeRuntime}
          streaming={streaming}
          stop={stop}
          locale={locale}
          sttSupported={voice.sttSupported}
          listening={voice.listening}
          onToggleListening={voice.toggleListening}
          canSteer={streaming && Boolean(input.trim())}
          onSteerOrQueue={handleSteerOrQueue}
          canSubmit={Boolean(input.trim()) && course.documents.length > 0}
        />
      </div>
    </form>
  );
}
