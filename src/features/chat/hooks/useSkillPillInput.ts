"use client";

import { useCallback, useMemo } from "react";
import {
  mergeUniqueSkillCommands,
  normalizeSkillCommand,
  stripActiveSlashToken,
} from "../skill-tokens";
import {
  filterAndRankSlashCommands,
  flattenGroupedPalette,
  groupSlashPaletteItems,
} from "../slash-palette-utils";

export interface SkillPillCommandOption {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi?: string;
  descEn?: string;
  category?: string;
  isSkill?: boolean;
  skillSlug?: string;
  isCustomized?: boolean;
}

const LEADING_COMMITTED_CMD_RE = /^\/([a-z][a-z0-9_-]{0,48})(?=[ \t]+|$)/i;

/**
 * Splits a canonical composer `input` string into:
 * - `attachedCommands`: leading known `/command` or `/skill` tokens that have been committed
 *   (followed by a space, e.g. `"/grill-me "` or `"/grill-me /document-writer Make PRD"`).
 * - `draftText`: the remaining free-text body shown inside the `<textarea>`.
 * - `slashQuery`: active `/...` query fragment at the end of `draftText` (even when pills are already attached!).
 */
export function parseComposerSkillPills(
  input: string,
  knownCommands: ReadonlySet<string>
): {
  attachedCommands: string[];
  draftText: string;
  slashQuery: string | null;
} {
  const attachedCommands: string[] = [];
  const seen = new Set<string>();
  let rest = input;

  while (rest.startsWith("/")) {
    const m = LEADING_COMMITTED_CMD_RE.exec(rest);
    if (!m) break;
    const cmd = `/${m[1].toLowerCase()}`;
    const after = rest.slice(m[0].length);
    // Only commit into a pill once followed by whitespace (so typing `/gr` stays editable in the menu)
    if (!knownCommands.has(cmd) || !/^[ \t]/.test(after)) {
      break;
    }
    if (!seen.has(cmd)) {
      seen.add(cmd);
      attachedCommands.push(cmd);
    }
    rest = after.replace(/^[ \t]+/, "");
  }

  const slashMatch = /(?:^|\s)\/([^\s/]{0,48})$/.exec(rest);
  const slashQuery = slashMatch ? slashMatch[1] : null;

  return {
    attachedCommands,
    draftText: rest,
    slashQuery,
  };
}

/**
 * Composes attached pill commands + current draft text back into canonical `input` string.
 * Preserves a trailing space when `attachedCommands` is non-empty and `draftText` is empty
 * so committed pills remain active while the user types their request.
 */
export function composeComposerSkillInput(
  attachedCommands: readonly string[],
  draftText: string
): string {
  if (attachedCommands.length === 0) return draftText;
  const prefix = attachedCommands.join(" ");
  if (!draftText) return `${prefix} `;
  return `${prefix} ${draftText}`;
}

export function useSkillPillInput<T extends SkillPillCommandOption>(args: {
  input: string;
  commands: readonly T[];
  onInputChange: (next: string) => void;
  slashDismissed?: boolean;
  /** Opens the categorized palette even when the user hasn't typed `/` yet (via Quick Skills button). */
  forceOpen?: boolean;
}) {
  const {
    input,
    commands,
    onInputChange,
    slashDismissed = false,
    forceOpen = false,
  } = args;

  const knownSet = useMemo(
    () => new Set(commands.map((c) => c.command.toLowerCase())),
    [commands]
  );

  const commandByToken = useMemo(() => {
    const map = new Map<string, T>();
    for (const c of commands) {
      map.set(c.command.toLowerCase(), c);
    }
    return map;
  }, [commands]);

  const parsed = useMemo(
    () => parseComposerSkillPills(input, knownSet),
    [input, knownSet]
  );

  const isSlashActive =
    !slashDismissed && (parsed.slashQuery !== null || forceOpen);
  const effectiveSlashQuery = parsed.slashQuery ?? "";

  const slashGroups = useMemo(() => {
    if (!isSlashActive) return [];
    const ranked = filterAndRankSlashCommands({
      commands,
      query: effectiveSlashQuery,
      attachedCommands: parsed.attachedCommands,
    });
    return groupSlashPaletteItems(ranked);
  }, [commands, effectiveSlashQuery, isSlashActive, parsed.attachedCommands]);

  /** Visual-order flat list matching `CategorizedSlashMenu` DOM order 1-to-1 */
  const slashMatches = useMemo(
    () => flattenGroupedPalette(slashGroups),
    [slashGroups]
  );

  const setDraftText = useCallback(
    (nextDraft: string) => {
      onInputChange(composeComposerSkillInput(parsed.attachedCommands, nextDraft));
    },
    [onInputChange, parsed.attachedCommands]
  );

  const attachCommand = useCallback(
    (rawCommand: string) => {
      const normalized = normalizeSkillCommand(rawCommand);
      if (!normalized) return;
      const nextPills = mergeUniqueSkillCommands(parsed.attachedCommands, normalized);
      const cleanedDraft = stripActiveSlashToken(parsed.draftText);
      onInputChange(composeComposerSkillInput(nextPills, cleanedDraft));
    },
    [onInputChange, parsed.attachedCommands, parsed.draftText]
  );

  const removeCommand = useCallback(
    (command: string) => {
      const target = command.toLowerCase();
      const nextPills = parsed.attachedCommands.filter((c) => c !== target);
      onInputChange(composeComposerSkillInput(nextPills, parsed.draftText));
    },
    [onInputChange, parsed.attachedCommands, parsed.draftText]
  );

  const popLastCommand = useCallback(() => {
    if (parsed.attachedCommands.length === 0) return false;
    const nextPills = parsed.attachedCommands.slice(0, -1);
    onInputChange(composeComposerSkillInput(nextPills, parsed.draftText));
    return true;
  }, [onInputChange, parsed.attachedCommands, parsed.draftText]);

  const attachedMeta = useMemo(
    () =>
      parsed.attachedCommands.map((cmd) => ({
        command: cmd,
        meta: commandByToken.get(cmd),
      })),
    [commandByToken, parsed.attachedCommands]
  );

  return {
    attachedCommands: parsed.attachedCommands,
    attachedMeta,
    draftText: parsed.draftText,
    slashQuery: parsed.slashQuery,
    isSlashActive,
    slashGroups,
    slashMatches,
    setDraftText,
    attachCommand,
    removeCommand,
    popLastCommand,
  };
}
