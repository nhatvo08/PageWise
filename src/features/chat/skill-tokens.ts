/**
 * Pure client-safe utilities for parsing and formatting leading `/skill` and `/command`
 * pills in chat composers and user message bubbles across Standalone, Reader, and Course chats.
 */

const SINGLE_SKILL_TOKEN_RE = /^\/([a-z][a-z0-9_-]{0,48})$/i;
const LEADING_SKILL_TOKEN_RE = /^\/([a-z][a-z0-9_-]{0,48})(?=\s|$)/i;

export interface ParsedSkillMessage {
  /** Normalized lowercase slash tokens in order, e.g. ["/grill-me", "/document-writer"] */
  commands: string[];
  /** Slugs without leading slash, e.g. ["grill-me", "document-writer"] */
  slugs: string[];
  /** Remaining user request text after leading slash tokens */
  body: string;
}

/**
 * Normalizes a command or skill slug to `/lowercase-slug`. Returns null if invalid.
 */
export function normalizeSkillCommand(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const prefixed = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const m = SINGLE_SKILL_TOKEN_RE.exec(prefixed);
  if (!m) return null;
  return `/${m[1].toLowerCase()}`;
}

/**
 * Extracts one or more leading `/skill` or `/command` tokens from a chat message.
 * Safely ignores paths containing additional slashes (e.g. `/api/chat` or `/usr/bin`).
 */
export function extractLeadingSkillTokens(text: string): ParsedSkillMessage {
  const commands: string[] = [];
  const slugs: string[] = [];
  const seen = new Set<string>();
  let rest = text.trimStart();

  while (rest.startsWith("/")) {
    const m = LEADING_SKILL_TOKEN_RE.exec(rest);
    if (!m) break;
    const slug = m[1].toLowerCase();
    const cmd = `/${slug}`;
    if (!seen.has(cmd)) {
      seen.add(cmd);
      commands.push(cmd);
      slugs.push(slug);
    }
    rest = rest.slice(m[0].length).replace(/^[ \t]+/, "");
  }

  return {
    commands,
    slugs,
    body: rest.trimEnd(),
  };
}

/**
 * Combines selected skill/command pills with user input into a clean canonical message string.
 */
export function formatWithSkillTokens(commands: readonly string[], body: string): string {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of commands) {
    const cmd = normalizeSkillCommand(raw);
    if (cmd && !seen.has(cmd)) {
      seen.add(cmd);
      normalized.push(cmd);
    }
  }
  const cleanBody = body.trim();
  if (normalized.length === 0) return cleanBody;
  if (!cleanBody) return normalized.join(" ");
  return `${normalized.join(" ")} ${cleanBody}`;
}

/**
 * Adds a command pill to an existing pill list without duplicates.
 */
export function mergeUniqueSkillCommands(
  existing: readonly string[],
  incoming: string
): string[] {
  const cmd = normalizeSkillCommand(incoming);
  if (!cmd) return [...existing];
  const lower = existing.map((c) => c.toLowerCase());
  if (lower.includes(cmd)) return [...existing];
  return [...existing, cmd];
}

const INTERACTIVE_QUESTION_SKILL_SLUGS = new Set([
  "grill-me",
  "socratic-coach",
  "decision-architect",
]);

/**
 * Checks whether a message explicitly invokes `/grill-me` (as a leading token or standalone mention).
 */
export function hasGrillMeToken(text: string): boolean {
  if (!text) return false;
  const parsed = extractLeadingSkillTokens(text);
  if (parsed.slugs.includes("grill-me")) return true;
  return /(?:^|\s)\/grill-me(?=\s|$)/i.test(text);
}

/**
 * Checks whether a message invokes any interactive interview/probing skill that relies
 * on `ask_user_question` (`/grill-me`, `/socratic-coach`, `/decision-architect`).
 */
export function hasInteractiveQuestionSkillToken(text: string): boolean {
  if (!text) return false;
  const parsed = extractLeadingSkillTokens(text);
  if (parsed.slugs.some((slug) => INTERACTIVE_QUESTION_SKILL_SLUGS.has(slug))) {
    return true;
  }
  return /(?:^|\s)\/(?:grill-me|socratic-coach|decision-architect)(?=\s|$)/i.test(text);
}

/**
 * Strips any trailing `/query` fragment being typed in the composer when selecting a pill.
 */
export function stripActiveSlashToken(input: string): string {
  return input.replace(/(?:^|\s)\/[^\s/]*$/, (m) => (m.startsWith(" ") ? " " : "")).trimStart();
}
