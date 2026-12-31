import type React from "react";

export interface CalloutMeta {
  type: string;
  label: string;
  color: string;
  bg: string;
  icon:
    | "info"
    | "tip"
    | "warning"
    | "danger"
    | "quote"
    | "question"
    | "example"
    | "success"
    | "abstract"
    | "note";
}

const CALLOUT_STYLES: Record<string, CalloutMeta> = {
  note: {
    type: "note",
    label: "Note",
    color: "#3b82f6",
    bg: "rgba(59, 130, 246, 0.08)",
    icon: "note",
  },
  info: {
    type: "info",
    label: "Info",
    color: "#0ea5e9",
    bg: "rgba(14, 165, 233, 0.08)",
    icon: "info",
  },
  tip: {
    type: "tip",
    label: "Tip",
    color: "#10b981",
    bg: "rgba(16, 185, 129, 0.09)",
    icon: "tip",
  },
  hint: {
    type: "tip",
    label: "Hint",
    color: "#10b981",
    bg: "rgba(16, 185, 129, 0.09)",
    icon: "tip",
  },
  important: {
    type: "important",
    label: "Important",
    color: "#8b5cf6",
    bg: "rgba(139, 92, 246, 0.09)",
    icon: "tip",
  },
  abstract: {
    type: "abstract",
    label: "Abstract",
    color: "#06b6d4",
    bg: "rgba(6, 182, 212, 0.08)",
    icon: "abstract",
  },
  summary: {
    type: "abstract",
    label: "Summary",
    color: "#06b6d4",
    bg: "rgba(6, 182, 212, 0.08)",
    icon: "abstract",
  },
  tldr: {
    type: "abstract",
    label: "TL;DR",
    color: "#06b6d4",
    bg: "rgba(6, 182, 212, 0.08)",
    icon: "abstract",
  },
  success: {
    type: "success",
    label: "Success",
    color: "#22c55e",
    bg: "rgba(34, 197, 94, 0.09)",
    icon: "success",
  },
  check: {
    type: "success",
    label: "Check",
    color: "#22c55e",
    bg: "rgba(34, 197, 94, 0.09)",
    icon: "success",
  },
  todo: {
    type: "note",
    label: "Todo",
    color: "#3b82f6",
    bg: "rgba(59, 130, 246, 0.08)",
    icon: "success",
  },
  question: {
    type: "question",
    label: "Question",
    color: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.09)",
    icon: "question",
  },
  faq: {
    type: "question",
    label: "FAQ",
    color: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.09)",
    icon: "question",
  },
  warning: {
    type: "warning",
    label: "Warning",
    color: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.10)",
    icon: "warning",
  },
  caution: {
    type: "warning",
    label: "Caution",
    color: "#f97316",
    bg: "rgba(249, 115, 22, 0.10)",
    icon: "warning",
  },
  danger: {
    type: "danger",
    label: "Danger",
    color: "#ef4444",
    bg: "rgba(239, 68, 68, 0.10)",
    icon: "danger",
  },
  bug: {
    type: "danger",
    label: "Bug",
    color: "#ef4444",
    bg: "rgba(239, 68, 68, 0.10)",
    icon: "danger",
  },
  example: {
    type: "example",
    label: "Example",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    icon: "example",
  },
  quote: {
    type: "quote",
    label: "Quote",
    color: "#64748b",
    bg: "rgba(100, 116, 139, 0.08)",
    icon: "quote",
  },
};

export function getCalloutMeta(rawType: string): CalloutMeta {
  const key = rawType.trim().toLowerCase();
  return CALLOUT_STYLES[key] || { ...CALLOUT_STYLES.note, label: rawType };
}

export function slugifyHeadingText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function extractReactNodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractReactNodeText).join("");
  if (node && typeof node === "object" && "props" in node) {
    const el = node as { props?: { children?: React.ReactNode } };
    return extractReactNodeText(el.props?.children);
  }
  return "";
}

function escapeLinkLabel(label: string): string {
  return label.replace(/([\[\]\\])/g, "\\$1");
}

/**
 * Split markdown text into alternating prose vs. fenced-code-block segments
 * using proper CommonMark fence matching (handles LF/CRLF and nested ``` vs ~~~).
 */
function splitByFencedCode(
  content: string
): Array<{ isCode: boolean; text: string }> {
  const lines = content.split("\n");
  const segments: Array<{ isCode: boolean; text: string }> = [];
  let buf: string[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;

  const flush = (isCode: boolean) => {
    if (buf.length > 0) {
      segments.push({ isCode, text: buf.join("\n") });
      buf = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (!fenceChar) {
      const openM = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
      if (openM) {
        const marker = openM[1];
        const ch = marker[0] as "`" | "~";
        if (!(ch === "`" && openM[2].includes("`"))) {
          flush(false);
          fenceChar = ch;
          fenceLen = marker.length;
          buf.push(rawLine);
          continue;
        }
      }
      buf.push(rawLine);
    } else {
      buf.push(rawLine);
      const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        flush(true);
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }
  flush(Boolean(fenceChar));
  return segments;
}

/**
 * Transform Obsidian wikilinks, embeds, doc links, unit citations, and inline #tags
 * into safe hash links (#pw-*) while protecting fenced code, inline code, LaTeX math,
 * existing markdown links/images, and URLs from corruption.
 */
export function transformObsidianMarkdown(
  content: string,
  options: {
    enableUnitLinks?: boolean;
    enableObsidian?: boolean;
  }
): string {
  if (!content) return "";
  if (!options.enableUnitLinks && !options.enableObsidian) return content;

  const segments = splitByFencedCode(content);

  return segments
    .map((seg) => {
      if (seg.isCode) return seg.text;

      // Protect display math, inline code, inline math, markdown links/images, and bare URLs
      const tokens: string[] = [];
      const shield = (raw: string) => {
        const idx = tokens.length;
        tokens.push(raw);
        return `\u0000PWT${idx}\u0000`;
      };

      let work = seg.text;
      // 1. Display math $$...$$
      work = work.replace(/\$\$[\s\S]*?\$\$/g, shield);
      // 2. Inline code spans (supports `` `code` ``)
      work = work.replace(/(`+)(?!`)(?:(?!\1)[^\r\n])+\1/g, shield);
      // 3. Inline math $...$
      work = work.replace(/(?<!\\)\$(?!\s)(?:\\\$|[^$\r\n])+?(?<!\s)\$/g, shield);
      // 4. Existing markdown images/links ![...](...) or [...](...)
      work = work.replace(/!?\[[^\]\r\n]*\]\([^)\r\n]*\)/g, shield);
      // 5. Bare http(s) URLs
      work = work.replace(/https?:\/\/[^\s)>]+/g, shield);

      // Transform Obsidian links & shield each generated markdown link immediately so #tag NEVER touches #pw-* hrefs
      if (options.enableUnitLinks || options.enableObsidian) {
        work = work.replace(
          /\[\[unit:(\d+)(?:\|([^\[\]\n]+))?\]\]/g,
          (_, num, label) => {
            const display = label ? String(label).trim() : `#${num}`;
            return shield(
              `[📍 ${escapeLinkLabel(display)}](#pw-unit-${num})`
            );
          }
        );
      }

      if (options.enableObsidian) {
        // [[doc:docId|Title]]
        work = work.replace(
          /\[\[doc:([^|\s#\[\]]+)(?:#([^|\[\]]+))?(?:\|([^\[\]]+))?\]\]/g,
          (_, docId, _heading, label) => {
            const display = (label || docId).trim();
            return shield(
              `[📖 ${escapeLinkLabel(display)}](#pw-doc-${encodeURIComponent(
                String(docId).trim()
              )})`
            );
          }
        );

        // ![[attachment:attId|Display Name]] smart document embeds
        work = work.replace(
          /!\[\[attachment:([^|\s#\[\]]+)(?:\|([^\[\]\n]+))?\]\]/gi,
          (_, attId, label) => {
            const cleanId = String(attId).trim();
            const display = (label || cleanId).trim();
            return shield(
              `[${escapeLinkLabel(display)}](#pw-attachment-${encodeURIComponent(
                cleanId
              )}::${encodeURIComponent(display)})`
            );
          }
        );

        // ![[Note Title#Heading]] embeds
        work = work.replace(/!\[\[([^\[\]\n]+)\]\]/g, (full, rawInner) => {
          const inner = String(rawInner).trim();
          const pipeIdx = inner.indexOf("|");
          const targetPart = (
            pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner
          ).trim();
          const hashIdx = targetPart.indexOf("#");
          const targetTitle = (
            hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart
          ).trim();
          const heading = (
            hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : ""
          ).trim();
          if (!targetTitle) return full;
          const display = heading ? `${targetTitle} › ${heading}` : targetTitle;
          return shield(
            `[${escapeLinkLabel(display)}](#pw-embed-${encodeURIComponent(
              targetTitle
            )}::${encodeURIComponent(heading)})`
          );
        });

        // [[Note Title#Heading|Alias]] wikilinks
        work = work.replace(/\[\[([^\[\]\n]+)\]\]/g, (full, rawInner) => {
          const inner = String(rawInner).trim();
          if (/^(unit|doc):/i.test(inner)) return full;
          const pipeIdx = inner.indexOf("|");
          const targetPart = (
            pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner
          ).trim();
          const alias = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "").trim();
          const hashIdx = targetPart.indexOf("#");
          const targetTitle = (
            hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart
          ).trim();
          const heading = (
            hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : ""
          ).trim();
          if (!targetTitle) return full;
          const display =
            alias || (heading ? `${targetTitle} › ${heading}` : targetTitle);
          return shield(
            `[${escapeLinkLabel(display)}](#pw-wiki-${encodeURIComponent(
              targetTitle
            )}::${encodeURIComponent(heading)})`
          );
        });

        // Inline #tag and #parent/child tags — runs ONLY on unshielded prose!
        work = work.replace(
          /(^|[\s([{-])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu,
          (full, prefix: string, tag: string) => {
            if (/^\d+$/.test(tag)) return full;
            if (
              /[0-9]/.test(tag) &&
              /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{8}$/.test(tag)
            ) {
              return full;
            }
            return `${prefix}${shield(
              `[#${escapeLinkLabel(tag)}](#pw-tag-${encodeURIComponent(tag)})`
            )}`;
          }
        );
      }

      // Restore all shielded tokens
      return work.replace(/\u0000PWT(\d+)\u0000/g, (_, idxStr) => {
        const idx = parseInt(idxStr, 10);
        return tokens[idx] ?? "";
      });
    })
    .join("\n");
}
