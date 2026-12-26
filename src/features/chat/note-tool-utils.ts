import { z } from "zod";
import type { NoteCategory } from "@/contracts";
import {
  decodeNoteHtmlEntities,
  sanitizeNoteProperties,
} from "@/features/notes/server";
import { openAiSafeRecord } from "@/lib/ai/json-schema-compat";
import type { NoteAction } from "./note-actions";

export const MAX_NOTE_CHARS = 200_000;
export const MAX_TOOL_MARKDOWN_CHARS = 300_000;

export const markdownInput = z
  .string()
  .min(1)
  .max(MAX_TOOL_MARKDOWN_CHARS);
export const titleInput = z.string().max(20_000);
export const categoryInput = z.string().nullable().optional();
export const listInput = z
  .union([z.array(z.unknown()).max(500), z.string().max(40_000), z.null()])
  .optional();
export const propertiesInput = z
  .union([
    z.array(z.unknown()).max(200),
    openAiSafeRecord(z.unknown()),
    z.string().max(40_000),
    z.null(),
  ])
  .optional();
export const booleanInput = z
  .union([z.boolean(), z.string(), z.number(), z.null()])
  .optional();

const NOTE_CATEGORIES: NoteCategory[] = [
  "general",
  "key_idea",
  "question",
  "review",
];

export function cleanNoteTitle(raw: unknown, maxLength = 300): string {
  return decodeNoteHtmlEntities(String(raw ?? ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function cleanCategory(
  raw: unknown,
  fallback: NoteCategory = "key_idea"
): NoteCategory {
  return normalizeNoteCategory(raw) ?? fallback;
}

export function normalizeNoteCategory(raw: unknown): NoteCategory | undefined {
  return NOTE_CATEGORIES.includes(raw as NoteCategory)
    ? (raw as NoteCategory)
    : undefined;
}

export function cleanBoolean(raw: unknown): boolean | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw !== 0;
  const value = String(raw).trim().toLowerCase();
  if (["true", "1", "yes", "on", "có", "co"].includes(value)) return true;
  if (["false", "0", "no", "off", "không", "khong"].includes(value)) return false;
  return undefined;
}

function cleanList(raw: unknown, maxItems: number, maxLength: number) {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        values = Array.isArray(parsed) ? parsed : trimmed.split(/[,\n]/);
      } catch {
        values = trimmed.split(/[,\n]/);
      }
    } else {
      values = trimmed.split(/[,\n]/);
    }
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    const clean = decodeNoteHtmlEntities(String(item ?? ""))
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^#+/, "")
      .replace(/^["']+|["']+$/g, "")
      .slice(0, maxLength);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function cleanTags(raw: unknown): string[] {
  return cleanList(raw, 50, 60);
}

export function cleanAliases(raw: unknown): string[] {
  return cleanList(raw, 30, 120);
}

export function cleanProperties(raw: unknown): Record<string, string> {
  return sanitizeNoteProperties(raw);
}

/** Compact, model-readable description of a validation failure. */
export function validationMessage(error: unknown): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues =
      (
        error as {
          issues?: Array<{ path?: Array<string | number>; message?: string }>;
        }
      ).issues ?? [];
    const text = issues
      .slice(0, 4)
      .map((issue) => {
        const path = issue.path?.length ? issue.path.join(".") : "input";
        return `${path}: ${issue.message ?? "invalid"}`;
      })
      .join("; ");
    if (text) return text.slice(0, 400);
  }
  return error instanceof Error
    ? error.message.slice(0, 400)
    : "Invalid input";
}

export function proposalResult(data: NoteAction, vi: boolean) {
  return {
    ok: true,
    summary: vi ? `Chờ duyệt: ${data.title}` : `Awaiting approval: ${data.title}`,
    __pwActionCard: data,
  };
}

export function errorResult(error: string) {
  return { ok: false, error };
}
