"use client";

import type React from "react";
import { useEffect, useMemo, useState } from "react";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { PinnedContextItem } from "../types";
import type { SlashCommandDef } from "../slash-commands";
import { usePopoverKeyboardNav } from "../hooks/usePopoverKeyboardNav";
import { useSkillPillInput } from "../hooks/useSkillPillInput";
import { filterMentionItems } from "./ContextMentionMenu";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_CLIENT_IMAGE_BYTES = 4 * 1024 * 1024;

function useChatComposerDomEffects(params: {
  plusOpen: boolean;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  draftText: string;
}) {
  const { plusOpen, setPlusOpen, plusMenuRef, textareaRef, draftText } = params;

  useEffect(() => {
    if (!plusOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlusOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [plusOpen, plusMenuRef, setPlusOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextH = Math.min(168, Math.max(44, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [draftText, textareaRef]);
}

function createImageFileHelpers(onAttachImage: (dataUrl: string) => void) {
  const readImageFile = (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return;
    if (file.size > MAX_CLIENT_IMAGE_BYTES) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") onAttachImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file" && ALLOWED_IMAGE_TYPES.has(item.type)) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          readImageFile(file);
          break;
        }
      }
    }
  };

  return { readImageFile, handlePaste };
}

interface ChatComposerPopoversParams {
  input: string;
  locale: "vi" | "en";
  effectiveSlashCommands: readonly SlashCommandDef[];
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  pinnedContexts: PinnedContextItem[];
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onInputChange: (val: string) => void;
  onAddPinnedContext?: (item: PinnedContextItem) => void;
  onAttachImage: (dataUrl: string) => void;
}

export function useChatComposerPopovers(params: ChatComposerPopoversParams) {
  const {
    input,
    locale,
    effectiveSlashCommands,
    units,
    toc,
    notes,
    highlights,
    pinnedContexts,
    plusMenuRef,
    textareaRef,
    onInputChange,
    onAddPinnedContext,
    onAttachImage,
  } = params;

  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashPickerOpen, setSlashPickerOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);

  const skillInput = useSkillPillInput({
    input,
    commands: effectiveSlashCommands,
    onInputChange,
    slashDismissed,
    forceOpen: slashPickerOpen,
  });

  useChatComposerDomEffects({
    plusOpen,
    setPlusOpen,
    plusMenuRef,
    textareaRef,
    draftText: skillInput.draftText,
  });

  const mentionMatch = !mentionDismissed
    ? /(?:^|\s)@([^\s@]{0,40})$/.exec(skillInput.draftText)
    : null;
  const hasSlashMenu =
    !mentionMatch && skillInput.isSlashActive && skillInput.slashMatches.length > 0;
  const pinnedIds = useMemo(
    () => new Set(pinnedContexts.map((p) => p.id)),
    [pinnedContexts]
  );

  const mentionQuery = mentionMatch ? mentionMatch[1] || "" : null;
  const slashItems = useMemo(
    () => (hasSlashMenu ? skillInput.slashMatches : []),
    [hasSlashMenu, skillInput.slashMatches]
  );
  const mentionItems = useMemo(
    () =>
      mentionQuery !== null && onAddPinnedContext
        ? filterMentionItems({
            query: mentionQuery,
            units,
            toc,
            notes,
            highlights,
            pinnedIds,
            locale,
          })
        : [],
    [highlights, locale, mentionQuery, notes, onAddPinnedContext, pinnedIds, toc, units]
  );

  const handleSelectSlashCommand = (cmd: SlashCommandDef) => {
    setSlashDismissed(true);
    setSlashPickerOpen(false);
    skillInput.attachCommand(cmd.command);
    textareaRef.current?.focus();
  };

  const handleSelectMention = (item: PinnedContextItem) => {
    if (!onAddPinnedContext) return;
    onAddPinnedContext(item);
    const cleaned = skillInput.draftText.replace(/(?:^|\s)@[^\s@]{0,40}$/, " ").trimStart();
    skillInput.setDraftText(cleaned);
    textareaRef.current?.focus();
  };

  const slashNav = usePopoverKeyboardNav({
    isOpen: hasSlashMenu,
    itemCount: slashItems.length,
    resetKey: `${skillInput.slashQuery ?? ""}:${slashPickerOpen ? "1" : "0"}`,
    onSelectIndex: (idx) => {
      const chosen = slashItems[idx];
      if (chosen) handleSelectSlashCommand(chosen);
    },
    onClose: () => {
      setSlashDismissed(true);
      setSlashPickerOpen(false);
    },
  });

  const mentionNav = usePopoverKeyboardNav({
    isOpen: Boolean(mentionMatch && onAddPinnedContext && mentionItems.length > 0),
    itemCount: mentionItems.length,
    resetKey: mentionQuery ?? "",
    onSelectIndex: (idx) => {
      const chosen = mentionItems[idx];
      if (chosen) handleSelectMention(chosen);
    },
    onClose: () => setMentionDismissed(true),
  });

  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (hasSlashMenu && slashNav.handleKeyDown(e)) return true;
    if (mentionMatch && onAddPinnedContext && mentionNav.handleKeyDown(e)) return true;
    if (e.key === "Escape" && (mentionMatch || skillInput.isSlashActive || slashPickerOpen)) {
      e.preventDefault();
      setMentionDismissed(true);
      setSlashDismissed(true);
      setSlashPickerOpen(false);
      return true;
    }
    return false;
  };

  const { readImageFile, handlePaste } = createImageFileHelpers(onAttachImage);

  return {
    plusOpen,
    setPlusOpen,
    setMentionDismissed,
    setSlashDismissed,
    slashPickerOpen,
    setSlashPickerOpen,
    skillInput,
    mentionMatch,
    hasSlashMenu,
    pinnedIds,
    slashItems,
    slashNav,
    mentionNav,
    handleSelectSlashCommand,
    handleSelectMention,
    handlePopoverKeyDown,
    readImageFile,
    handlePaste,
  };
}
