import type { NoteCategory } from "@/contracts";

const SAFE_YAML_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;

export interface ParsedFrontmatter {
  title?: string;
  pwId?: string;
  category?: NoteCategory;
  isPinned?: boolean;
  dailyDate?: string;
  tags: string[];
  aliases: string[];
  properties: Record<string, string>;
  body: string;
}

function unquoteYaml(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return trimmed;
}

function splitYamlFlowArray(inner: string): string[] {
  const items: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let escape = false;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escape) {
      cur += ch;
      escape = false;
      continue;
    }
    if (ch === "\\" && quote === '"') {
      cur += ch;
      escape = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && !quote) {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === quote) {
      quote = null;
      cur += ch;
      continue;
    }
    if (ch === "," && !quote) {
      const cleaned = unquoteYaml(cur).replace(/^#/, "").trim();
      if (cleaned) items.push(cleaned);
      cur = "";
      continue;
    }
    cur += ch;
  }
  const tail = unquoteYaml(cur).replace(/^#/, "").trim();
  if (tail) items.push(tail);
  return items;
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseObsidianFrontmatter(rawInput: string): ParsedFrontmatter {
  const raw = rawInput.replace(/^\uFEFF/, "");
  const result: ParsedFrontmatter = {
    tags: [],
    aliases: [],
    properties: {},
    body: raw,
  };

  // Handle both non-empty and empty YAML frontmatter blocks
  const match = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)([\s\S]*)$/.exec(raw);
  if (!match) return result;

  const yamlBlock = match[1] || "";
  // Strip at most one blank separator line immediately after closing `---`
  result.body = match[2].replace(/^\r?\n/, "");

  const lines = yamlBlock.split(/\r?\n/);
  let activeListKey: "tags" | "aliases" | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (activeListKey && /^-\s+(.+)$/.test(trimmed)) {
      const item = unquoteYaml(trimmed.replace(/^-\s+/, "")).replace(/^#/, "");
      if (item) {
        if (activeListKey === "tags") result.tags.push(item);
        else result.aliases.push(item);
      }
      continue;
    }

    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(trimmed);
    if (!kv) {
      activeListKey = null;
      continue;
    }

    const key = kv[1];
    const val = kv[2].trim();
    activeListKey = null;

    if (key === "tags" || key === "aliases") {
      if (!val) {
        activeListKey = key;
      } else if (val.startsWith("[") && val.endsWith("]")) {
        const items = splitYamlFlowArray(val.slice(1, -1));
        if (key === "tags") result.tags.push(...items);
        else result.aliases.push(...items);
      } else {
        const single = unquoteYaml(val).replace(/^#/, "");
        if (single) {
          if (key === "tags") result.tags.push(single);
          else result.aliases.push(single);
        }
      }
      continue;
    }

    const unquoted = unquoteYaml(val);
    if (key === "pw_id") {
      if (unquoted) result.pwId = unquoted;
    } else if (key === "title") result.title = unquoted;
    else if (
      key === "category" &&
      ["general", "key_idea", "question", "review"].includes(unquoted)
    ) {
      result.category = unquoted as NoteCategory;
    } else if (key === "pinned") {
      result.isPinned = unquoted.toLowerCase() === "true";
    } else if (key === "daily_date" && isValidCalendarDate(unquoted)) {
      result.dailyDate = unquoted;
    } else if (
      ![
        "pw_id",
        "created",
        "updated",
        "pagewise_document",
        "pagewise_document_id",
        "pagewise_unit",
        "pagewise_unit_label",
      ].includes(key) &&
      SAFE_YAML_KEY_RE.test(key) &&
      unquoted &&
      Object.keys(result.properties).length < 50
    ) {
      result.properties[key] = unquoted.slice(0, 500);
    }
  }

  return result;
}

