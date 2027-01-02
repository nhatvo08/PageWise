"use client";

import React, { useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  ActiveSkillPillsBar,
  ChatQueueBar,
  useChatQueueAndSteer,
  useEnabledSkills,
  usePopoverKeyboardNav,
  useSkillPillInput,
  useVoiceIO,
  type ChatRuntimeOptions,
  type SkillPillCommandOption,
} from "@/features/chat";
import {
  courseCommands,
  mentionOptions,
  mentionedIds,
  parseCourseCommand,
} from "../course-commands";
import type { CourseDetail } from "../schemas";
import {
  ComposerActionBar,
  ComposerAutocompletePopover,
  ComposerSelectionBar,
} from "./CourseChatComposerParts";

export interface TurnOptions {
  claimQueueItem?: () => boolean;
  preserveDraft?: boolean;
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

function buildCourseSkillCommands(
  enabledSkills: ReturnType<typeof useEnabledSkills>
): SkillPillCommandOption[] {
  const base: SkillPillCommandOption[] = courseCommands().map((c) => ({
    id: c.id,
    command: c.command,
    labelVi: c.labelVi,
    labelEn: c.labelEn,
    descVi: c.descVi,
    descEn: c.descEn,
    isSkill: c.command === "/grill-me",
    skillSlug: c.command === "/grill-me" ? "grill-me" : undefined,
  }));
  const used = new Set(base.map((c) => c.command.toLowerCase()));
  const skillEntries: SkillPillCommandOption[] = enabledSkills
    .filter((s) => !used.has(`/${s.slug.toLowerCase()}`))
    .map((s) => ({
      id: `skill:${s.slug}`,
      command: `/${s.slug.toLowerCase()}`,
      labelVi: s.name,
      labelEn: s.name,
      descVi: s.description || `Skill: ${s.name}`,
      descEn: s.description || `Skill: ${s.name}`,
      isSkill: true,
      skillSlug: s.slug,
    }));
  return [...base, ...skillEntries];
}

function CourseComposerTextarea({
  textareaRef,
  draftText,
  attachedCommands,
  locale,
  placeholder,
  streaming,
  input,
  onPaste,
  onDraftChange,
  onPopoverKeyDown,
  onPopLastCommand,
  onSteerOrQueue,
}: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  draftText: string;
  attachedCommands: string[];
  locale: "vi" | "en";
  placeholder: string;
  streaming: boolean;
  input: string;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onDraftChange: (val: string) => void;
  onPopoverKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  onPopLastCommand: () => void;
  onSteerOrQueue: (mode: "auto" | "queue") => void;
}) {
  return (
    <textarea
      ref={textareaRef}
      rows={2}
      maxLength={8000}
      value={draftText}
      onPaste={onPaste}
      onChange={(e) => onDraftChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (onPopoverKeyDown(e)) return;
        if (e.key === "Backspace" && !draftText && attachedCommands.length > 0) {
          e.preventDefault();
          onPopLastCommand();
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          if (streaming && input.trim()) {
            onSteerOrQueue(e.altKey ? "queue" : "auto");
            return;
          }
          e.currentTarget.form?.requestSubmit();
        }
      }}
      placeholder={
        attachedCommands[0]
          ? locale === "vi"
            ? `Nhập yêu cầu cho ${attachedCommands[0]}... (gõ / để gắn thêm skill)`
            : `Describe your request for ${attachedCommands[0]}... (type / to add skill)`
          : placeholder
      }
      className="block w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-[13px] leading-relaxed outline-none max-h-40"
    />
  );
}

function useCourseComposerPopoverNavs(params: {
  hasSlashMenu: boolean;
  slashMatches: SkillPillCommandOption[];
  slashQuery: string | null;
  slashPickerOpen: boolean;
  mention: RegExpMatchArray | null;
  mentionItems: ReturnType<typeof mentionOptions>;
  onSelectSlashCommand: (command: string) => void;
  onSelectMention: (token: string) => void;
  setSlashDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  setSlashPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMentionDismissed: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const {
    hasSlashMenu,
    slashMatches,
    slashQuery,
    slashPickerOpen,
    mention,
    mentionItems,
    onSelectSlashCommand,
    onSelectMention,
    setSlashDismissed,
    setSlashPickerOpen,
    setMentionDismissed,
  } = params;

  const slashNav = usePopoverKeyboardNav({
    isOpen: hasSlashMenu,
    itemCount: slashMatches.length,
    resetKey: `${slashQuery ?? ""}:${slashPickerOpen ? "1" : "0"}`,
    onSelectIndex: (idx) => {
      const chosen = slashMatches[idx];
      if (chosen) onSelectSlashCommand(chosen.command);
    },
    onClose: () => {
      setSlashDismissed(true);
      setSlashPickerOpen(false);
    },
  });

  const mentionNav = usePopoverKeyboardNav({
    isOpen: Boolean(mention),
    itemCount: mentionItems.length,
    resetKey: mention?.[1] ?? "",
    onSelectIndex: (idx) => {
      const chosen = mentionItems[idx];
      if (chosen) onSelectMention(chosen.token);
    },
    onClose: () => setMentionDismissed(true),
  });

  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (hasSlashMenu && slashNav.handleKeyDown(e)) return true;
    if (mention && mentionNav.handleKeyDown(e)) return true;
    return false;
  };

  return { slashNav, mentionNav, handlePopoverKeyDown };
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
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashPickerOpen, setSlashPickerOpen] = useState(false);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const enabledSkills = useEnabledSkills();

  const effectiveCommands = useMemo<SkillPillCommandOption[]>(
    () => buildCourseSkillCommands(enabledSkills),
    [enabledSkills]
  );

  const skillInput = useSkillPillInput({
    input,
    commands: effectiveCommands,
    onInputChange: setInput,
    slashDismissed,
    forceOpen: slashPickerOpen,
  });

  const mention = !mentionDismissed
    ? skillInput.draftText.match(/(?:^|\s)@([^@]*)$/)
    : null;
  const mentionItems = useMemo(
    () => (mention ? mentionOptions(course, mention[1]) : []),
    [course, mention]
  );
  const hasMentionMenu = Boolean(mention && mentionItems.length > 0);
  const hasSlashMenu = !mention && skillInput.slashMatches.length > 0;
  const cmd = parseCourseCommand(input, locale);
  const isDeep = deep || cmd.deep || skillInput.attachedCommands.includes("/deep-research");
  const webEnabled = Boolean(runtimeOptions.webSearch);
  const codeEnabled = Boolean(runtimeOptions.codeExecution);
  const toolsEnabled = runtimeOptions.agenticTools !== false;
  const options = mentionOptions(course, "");

  const handleSelectSlashCommand = (command: string) => {
    setSlashDismissed(true);
    setSlashPickerOpen(false);
    skillInput.attachCommand(command);
    textareaRef.current?.focus();
  };

  const handleSelectMention = (token: string) => {
    setTokens((prev) => [...new Set([...prev, token])]);
    const atIdx = skillInput.draftText.lastIndexOf("@");
    if (atIdx >= 0) {
      skillInput.setDraftText(skillInput.draftText.slice(0, atIdx));
    }
    setMentionDismissed(true);
    textareaRef.current?.focus();
  };

  const { slashNav, mentionNav, handlePopoverKeyDown } = useCourseComposerPopoverNavs({
    hasSlashMenu,
    slashMatches: skillInput.slashMatches,
    slashQuery: skillInput.slashQuery,
    slashPickerOpen,
    mention,
    mentionItems,
    onSelectSlashCommand: handleSelectSlashCommand,
    onSelectMention: handleSelectMention,
    setSlashDismissed,
    setSlashPickerOpen,
    setMentionDismissed,
  });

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
      handleSteerOrQueue("auto");
      return;
    }
    const payloadImage = imageDataUrl;
    setImageDataUrl(null);
    // Keep clean `/skill ...` message so user bubble renders pills while backend injects directives
    const outgoing = input.trim().slice(0, 8000);
    void sendMessage(outgoing, {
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
    onSendQueued: (queuedText, claimQueueItem) => {
      return sendMessage(queuedText.slice(0, 8000), {
        claimQueueItem, preserveDraft: true,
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
    void queueCtrl.submitWhileStreaming(text, mode, () => setInput(""));
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative border-t p-2.5 sm:p-3 text-xs space-y-2"
      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-elevated)" }}
    >
      {(hasMentionMenu || hasSlashMenu) && (
        <ComposerAutocompletePopover
          locale={locale}
          mentionItems={hasMentionMenu ? mentionItems : null}
          slashMatches={skillInput.slashMatches}
          slashActiveIndex={slashNav.activeIndex}
          slashInteractionSource={slashNav.interactionSource}
          onSlashPointerMove={slashNav.onItemPointerMove}
          mentionActiveIndex={mentionNav.activeIndex}
          mentionInteractionSource={mentionNav.interactionSource}
          onMentionPointerMove={mentionNav.onItemPointerMove}
          onSelectMention={handleSelectMention}
          onSelectCommand={handleSelectSlashCommand}
          onClose={() => {
            setSlashDismissed(true);
            setSlashPickerOpen(false);
            setMentionDismissed(true);
          }}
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
        full={queueCtrl.full}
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
        <ActiveSkillPillsBar
          pills={skillInput.attachedMeta}
          locale={locale}
          onRemove={skillInput.removeCommand}
          compact
        />
        <CourseComposerTextarea
          textareaRef={textareaRef}
          draftText={skillInput.draftText}
          attachedCommands={skillInput.attachedCommands}
          locale={locale}
          placeholder={t("nbAsk2")}
          streaming={streaming}
          input={input}
          onPaste={handlePaste}
          onDraftChange={(val) => {
            setSlashDismissed(false);
            setMentionDismissed(false);
            if (slashPickerOpen && !val.includes("/")) setSlashPickerOpen(false);
            skillInput.setDraftText(val);
          }}
          onPopoverKeyDown={handlePopoverKeyDown}
          onPopLastCommand={skillInput.popLastCommand}
          onSteerOrQueue={handleSteerOrQueue}
        />
        <ComposerActionBar
          fileInputRef={fileInputRef}
          onSelectImage={(file) => readComposerImageFile(file, setImageDataUrl)}
          t={t}
          slashPickerOpen={slashPickerOpen}
          onToggleSlashPicker={() => {
            setMentionDismissed(true);
            setSlashDismissed(false);
            setSlashPickerOpen((v) => !v);
            textareaRef.current?.focus();
          }}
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
