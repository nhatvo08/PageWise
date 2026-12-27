import { studioFences } from "./formats";
import { compileDesign } from "./visual-source";
import type {
  ArtifactKind,
  ArtifactRevisionItem,
  StudioArtifact,
  VersionedStudioArtifact,
} from "./schemas";

interface ParsedFenceMeta {
  lang: string;
  title?: string;
  id?: string;
  explicitArtifact: boolean;
}

const META_ATTR_RE =
  /([a-zA-Z_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g;

export function parseFenceInfo(infoLine: string): ParsedFenceMeta {
  const trimmed = infoLine.trim();
  if (!trimmed) {
    return { lang: "", explicitArtifact: false };
  }
  const spaceIdx = trimmed.search(/\s/);
  const lang = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx))
    .trim()
    .toLowerCase();
  const rest = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1).trim();

  let title: string | undefined;
  let id: string | undefined;
  let explicitArtifact = /\bartifact\b/i.test(rest);

  META_ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = META_ATTR_RE.exec(rest)) !== null) {
    const key = m[1].toLowerCase();
    const val = (m[2] ?? m[3] ?? m[4] ?? "").trim().replaceAll("&quot;", '"').replaceAll("&amp;", "&");
    if (!val) continue;
    if (key === "title" || key === "name") {
      title = val;
      explicitArtifact = true;
    } else if (key === "id" || key === "key") {
      id = val;
      explicitArtifact = true;
    }
  }

  return { lang, title, id, explicitArtifact };
}

function normalizeArtifactKey(
  kind: ArtifactKind,
  title: string,
  explicitId?: string
): string {
  if (explicitId) {
    // Implicit keys and generated filenames contain punctuation and Unicode.
    // Preserve them when an edit echoes the key as an explicit id.
    if (explicitId.startsWith(kind + ":")) return explicitId.slice(0, 200);
    return explicitId
      .toLowerCase()
      .replace(/[^a-z0-9:_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || `${kind}:artifact`;
  }
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .slice(0, 100);
  return `${kind}:${slug || "untitled"}`;
}

function inferReactTitle(code: string): string {
  const fnMatch =
    /(?:export\s+default\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*\(/.exec(code) ||
    /(?:export\s+default\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*=/.exec(code);
  return fnMatch?.[1] ? `${fnMatch[1]} (React)` : "React Component";
}

function inferMarkdownTitle(code: string): string {
  const h1 = /^#\s+(.+)$/m.exec(code);
  return h1?.[1]?.trim().slice(0, 80) || "Markdown Document";
}

type ClassifiedBlock = { kind: ArtifactKind; title: string; codeLang: string };
type BlockClassifier = (meta: ParsedFenceMeta, code: string, isStreaming: boolean) => ClassifiedBlock | null;

const reactRule: BlockClassifier = ({ lang, title, explicitArtifact }, code, isStreaming) =>
  code.length >= (isStreaming ? 20 : 40) || explicitArtifact
    ? { kind: "react", codeLang: lang === "react" ? "tsx" : lang, title: title || inferReactTitle(code) }
    : null;

const markdownRule: BlockClassifier = ({ title, explicitArtifact }, code) =>
  explicitArtifact || code.split("\n").length >= 14
    ? { kind: "markdown", codeLang: "markdown", title: title || inferMarkdownTitle(code) }
    : null;

const csvRule: BlockClassifier = ({ lang, title }, code) =>
  code.split("\n").length >= 2
    ? { kind: "csv", codeLang: lang, title: title || (lang === "tsv" ? "TSV Table" : "CSV Table") }
    : null;

const mermaidRule: BlockClassifier = ({ title, explicitArtifact }, code) =>
  explicitArtifact || code.length >= 12 ? { kind: "mermaid", codeLang: "mermaid", title: title || "Mermaid Diagram" } : null;

const yamlRule: BlockClassifier = ({ title, explicitArtifact }, code) =>
  code.split("\n").length >= 4 || explicitArtifact ? { kind: "yaml", codeLang: "yaml", title: title || "YAML Config" } : null;

const LANG_CLASSIFIERS: Record<string, BlockClassifier> = {
  html: ({ title, explicitArtifact }, code, isStreaming) => {
    if (!explicitArtifact && code.length < (isStreaming ? 18 : 40)) return null;
    const titleMatch = /<title>([^<]+)<\/title>/i.exec(code);
    return { kind: "html", codeLang: "html", title: title || titleMatch?.[1]?.trim() || "HTML Preview" };
  },
  jsx: reactRule,
  tsx: reactRule,
  react: reactRule,
  svg: ({ title }, code, isStreaming) =>
    code.includes("<svg") || isStreaming ? { kind: "svg", codeLang: "svg", title: title || "SVG Graphic" } : null,
  mermaid: mermaidRule,
  mmd: mermaidRule,
  markdown: markdownRule,
  md: markdownRule,
  csv: csvRule,
  tsv: csvRule,
  json: ({ title, explicitArtifact }, code, isStreaming) =>
    code.length >= (isStreaming ? 20 : 40) || explicitArtifact ? { kind: "json", codeLang: "json", title: title || "JSON Data" } : null,
  yaml: yamlRule,
  yml: yamlRule,
  xml: ({ title, explicitArtifact }, code) =>
    code.length >= 40 || explicitArtifact ? { kind: "xml", codeLang: "xml", title: title || "XML Document" } : null,
  ics: ({ title }, code) =>
    code.includes("BEGIN:VCALENDAR") ? { kind: "ics", codeLang: "ics", title: title || "Calendar Schedule" } : null,
};

function classifyBlock(
  meta: ParsedFenceMeta,
  code: string,
  isStreaming: boolean
): ClassifiedBlock | null {
  const { lang, title: explicitTitle, explicitArtifact } = meta;
  if (lang === "design") return { kind: "svg", codeLang: "svg", title: explicitTitle || "Design" };
  const format = studioFences.get(lang);
  if (format) {
    const [kind, title] = format;
    return { kind, codeLang: kind, title: explicitTitle || title };
  }
  const classifier = LANG_CLASSIFIERS[lang];
  if (classifier) return classifier(meta, code, isStreaming);
  const minCodeLines = explicitArtifact ? 1 : isStreaming ? 8 : 12;
  if (lang && lang !== "text" && lang !== "txt" && code.split("\n").length >= minCodeLines) {
    return { kind: "code", codeLang: lang, title: explicitTitle || `${lang.toUpperCase()} Snippet` };
  }
  return null;
}

export interface DetectStudioArtifactsOptions {
  preserveDesignSource?: boolean;
  idPrefix?: string;
  allowUnclosed?: boolean;
  maxArtifacts?: number;
}

export function studioFence(item: { id: string; title: string; language: string; content: string }) {
  const attr = (value: string) => value.replace(/[\r\n`]/g, " ").replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  let length = 3;
  for (const run of item.content.matchAll(/`{3,}/g)) length = Math.max(length, run[0].length + 1);
  const fence = "`".repeat(length);
  return [fence + attr(item.language) + ' title="' + attr(item.title) + '" id="' + attr(item.id) + '" pw-studio', item.content, fence].join("\n");
}

const closedFences = () => /^ {0,3}(`{3,})([^\n`]*)\r?\n([\s\S]*?)^ {0,3}\1`*[ \t]*\r?$/gm;

// Leave ordinary code examples alone. The source for a published artifact
// remains in the original message for copying, exporting and opening Studio.
export function studioChatText(content: string) {
  if (!content.includes(" pw-studio")) return content;
  return content.replace(closedFences(), (block, _marker, info: string, source: string) =>
    info.trimEnd().endsWith(" pw-studio") && classifyBlock(parseFenceInfo(info), source.trim(), false)
      ? "" : block).trimEnd();
}

/**
 * Detects studio artifacts from Markdown content, including metadata headers
 * like ```tsx title="Dashboard" id="sales-dash" and optionally unclosed
 * streaming code fences while the assistant is still writing.
 */
export function detectStudioArtifactsInMarkdown(
  content: string,
  options: DetectStudioArtifactsOptions = {}
): StudioArtifact[] {
  const { idPrefix = "art", allowUnclosed = false, maxArtifacts = 12 } = options;
  const out: StudioArtifact[] = [];
  if (!content.includes("```")) return out;
  const closedRe = closedFences();

  let m: RegExpExecArray | null;
  let idx = 0;
  let lastIndex = 0;

  while ((m = closedRe.exec(content)) !== null) {
    lastIndex = closedRe.lastIndex;
    const meta = parseFenceInfo(m[2] || "");
    const code = m[3].trim();
    if (!code) continue;

    const classified = classifyBlock(meta, code, false);
    if (!classified) continue;
    const rawDesign = meta.lang === "design" && options.preserveDesignSource;
    const design = meta.lang==="design" && !rawDesign ? compileDesign(code) : undefined;

    out.push({
      id: `${idPrefix}-${idx++}`,
      artifactKey: normalizeArtifactKey(
        classified.kind,
        classified.title,
        meta.id
      ),
      title: classified.title,
      kind: design===null ? "code" : classified.kind,
      codeLang: rawDesign ? "design" : design===null ? "json" : classified.codeLang,
      code: design ?? code,
      source: "ai",
      isStreaming: false,
      metadata: { origin: "markdown" },
    });

    if (out.length >= maxArtifacts) return out;
  }

  if (allowUnclosed && out.length < maxArtifacts) {
    const tail = content.slice(lastIndex);
    const openMatch = /(?:^|\n) {0,3}`{3,}([^\n`]*)\r?\n([\s\S]+)$/.exec(tail);
    if (openMatch) {
      const meta = parseFenceInfo(openMatch[1] || "");
      const code = openMatch[2].trim();
      if (code.length >= 16) {
        const classified = classifyBlock(meta, code, true);
        if (classified) {
          out.push({
            id: `${idPrefix}-${idx++}`,
            artifactKey: normalizeArtifactKey(
              classified.kind,
              classified.title,
              meta.id
            ),
            title: classified.title,
            kind: classified.kind,
            codeLang: classified.codeLang,
            code,
            source: "ai",
            isStreaming: true,
            metadata: { origin: "markdown" },
          });
        }
      }
    }
  }

  return out;
}

export function revisionToStudioArtifact(
  rev: ArtifactRevisionItem
): StudioArtifact {
  return {
    id: `rev:${rev.id}`,
    artifactKey: rev.artifactKey,
    title: rev.title,
    kind: rev.kind,
    codeLang: rev.codeLang,
    code: rev.content,
    source: rev.source,
    revisionId: rev.id,
    createdAt: rev.createdAt,
    metadata: {
      ...rev.metadata,
      origin: rev.metadata?.origin ?? "user_revision",
    },
  };
}

/**
 * Combines AI-detected artifacts with SQLite user revisions and computes
 * sequential versions (v1, v2, v3...) per stable artifactKey.
 */
export function buildVersionedStudioArtifacts(
  aiArtifacts: StudioArtifact[],
  revisions: ArtifactRevisionItem[] = []
): VersionedStudioArtifact[] {
  // A user-created template can precede the first AI response for its key.
  const before = new Map<StudioArtifact, StudioArtifact[]>();
  const trailing: StudioArtifact[] = [];
  if (revisions.length) {
    const aiByKey = new Map<string, StudioArtifact[]>();
    for (const item of aiArtifacts) {
      const versions = aiByKey.get(item.artifactKey) ?? [];
      versions.push(item);
      aiByKey.set(item.artifactKey, versions);
    }
    for (const rev of revisions) {
      const next = aiByKey.get(rev.artifactKey)?.[rev.metadata?.aiCountBefore ?? -1];
      const item = revisionToStudioArtifact(rev);
      if (!next) trailing.push(item);
      else {
        const group = before.get(next) ?? [];
        group.push(item);
        before.set(next, group);
      }
    }
  }

  const combined: StudioArtifact[] = [];
  for (const item of aiArtifacts) {
    const group = before.get(item);
    if (group) combined.push(...group);
    combined.push(item);
  }
  combined.push(...trailing);

  const counts = new Map<string, number>();
  for (const item of combined) {
    counts.set(item.artifactKey, (counts.get(item.artifactKey) ?? 0) + 1);
  }

  const seen = new Map<string, number>();
  return combined.map((item) => {
    const v = (seen.get(item.artifactKey) ?? 0) + 1;
    seen.set(item.artifactKey, v);
    return {
      ...item,
      version: v,
      totalVersions: counts.get(item.artifactKey) ?? 1,
    };
  });
}

export function parseCsvRows(csv: string, maxRows = 500, delimiter = ",", preserve = false): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(preserve ? cell : cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && csv[i + 1] === "\n") i += 1;
      row.push(preserve ? cell : cell.trim());
      if (preserve || row.some((v) => v.length > 0)) {
        rows.push(row);
        if (rows.length >= maxRows) return rows;
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0 || (preserve && csv.endsWith('"'))) {
    row.push(preserve ? cell : cell.trim());
    if ((preserve || row.some((v) => v.length > 0)) && rows.length < maxRows) {
      rows.push(row);
    }
  }

  return rows;
}
