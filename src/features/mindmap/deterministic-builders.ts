import { schema } from "@/db";
import { sanitizeMermaidDiagram } from "@/lib/ai/structured";
import { extractTermAndDefinition } from "@/lib/learning/highlight-to-card";
import {
  getHighlightRoleLabel,
  parseHighlightSemantics,
  type HighlightColor,
  type SummaryFormat,
} from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";

function cleanNodeLabel(raw: string, maxLen = 54): string {
  const clean = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[()[\]{}"'`<>#;:|\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "Topic";
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function extractLeadSentences(text: string, maxSentences = 2): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const raw = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24 && s.length <= 280);
  if (raw.length <= maxSentences) return raw;

  const freq = new Map<string, number>();
  for (const s of raw) {
    for (const w of s.toLowerCase().split(/\W+/)) {
      if (w.length >= 4) freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }
  const scored = raw.map((sentence, idx) => {
    let score = idx === 0 ? 3 : idx === 1 ? 1.5 : 0;
    for (const w of sentence.toLowerCase().split(/\W+/)) {
      if (w.length >= 4) score += Math.min(3, freq.get(w) ?? 0) * 0.25;
    }
    return { sentence, idx, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored
    .slice(0, maxSentences)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);
}

export function buildDeterministicMermaid(params: {
  rootTitle: string;
  toc: TocItem[];
  concepts: Array<typeof schema.concepts.$inferSelect>;
  highlights: Array<typeof schema.highlights.$inferSelect>;
  locale: "vi" | "en";
}): string {
  const { rootTitle, toc, concepts, highlights, locale } = params;
  const lines: string[] = [
    "mindmap",
    `  root((${cleanNodeLabel(rootTitle, 44)}))`,
  ];

  const conceptsByUnit = new Map<number, string[]>();
  for (const c of concepts) {
    const list = conceptsByUnit.get(c.unitIndex) ?? [];
    if (list.length < 4) list.push(cleanNodeLabel(c.title, 42));
    conceptsByUnit.set(c.unitIndex, list);
  }

  const hlByUnit = new Map<number, string[]>();
  const prioritizedHl = [...highlights].sort((a, b) => {
    const rank: Record<string, number> = {
      purple: 0,
      blue: 1,
      yellow: 2,
      green: 3,
      pink: 4,
    };
    return (rank[a.color] ?? 5) - (rank[b.color] ?? 5);
  });
  for (const h of prioritizedHl) {
    const list = hlByUnit.get(h.unitIndex) ?? [];
    if (list.length < 3) {
      const term = extractTermAndDefinition(h.selectedText, h.note).term;
      list.push(cleanNodeLabel(term, 44));
    }
    hlByUnit.set(h.unitIndex, list);
  }

  const topBranches = toc.slice(0, 8);
  if (topBranches.length > 0) {
    for (const item of topBranches) {
      lines.push(`    ${cleanNodeLabel(item.title, 44)}`);
      const unitConcepts = conceptsByUnit.get(item.unitIndex) ?? [];
      const unitHighlights = hlByUnit.get(item.unitIndex) ?? [];
      const leaves = [...new Set([...unitConcepts, ...unitHighlights])].slice(0, 4);
      for (const leaf of leaves) {
        lines.push(`      ${leaf}`);
      }
    }
  } else {
    if (concepts.length > 0) {
      lines.push(`    ${locale === "vi" ? "Khái niệm cốt lõi" : "Core Concepts"}`);
      for (const c of concepts.slice(0, 6)) {
        lines.push(`      ${cleanNodeLabel(c.title, 44)}`);
      }
    }
    if (prioritizedHl.length > 0) {
      lines.push(`    ${locale === "vi" ? "Điểm nhấn đã đánh dấu" : "Key Highlights"}`);
      for (const h of prioritizedHl.slice(0, 6)) {
        const term = extractTermAndDefinition(h.selectedText, h.note).term;
        lines.push(`      ${cleanNodeLabel(term, 44)}`);
      }
    }
    if (concepts.length === 0 && prioritizedHl.length === 0) {
      lines.push(`    ${locale === "vi" ? "Nội dung chính" : "Main Topics"}`);
      lines.push(`      ${cleanNodeLabel(rootTitle, 44)}`);
    }
  }

  return sanitizeMermaidDiagram(lines.join("\n"), rootTitle);
}

function buildGlossary(
  { concepts, highlights, semantics, locale }: Parameters<typeof buildDeterministicMarkdown>[0],
  parts: string[]
) {
  const rows: Array<{ term: string; def: string; loc: string }> = [];
  const seen = new Set<string>();
  for (const c of concepts) {
    const key = c.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push({
      term: c.title.trim(),
      def: (c.shortDefinition || c.sourceQuote || "—").replace(/\|/g, "\\|").slice(0, 220),
      loc: c.unitLabel || `#${c.unitIndex}`,
    });
  }
  for (const h of highlights) {
    const role = semantics[h.color as HighlightColor]?.role;
    if (role !== "definition" && rows.length >= 12) continue;
    const ext = extractTermAndDefinition(h.selectedText, h.note);
    const key = ext.term.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push({
      term: ext.term.replace(/\|/g, "\\|"),
      def: ext.definition.replace(/\|/g, "\\|").slice(0, 220),
      loc: h.unitLabel || `#${h.unitIndex}`,
    });
  }
  if (rows.length > 0) {
    const header =
      locale === "vi"
        ? "| Thuật ngữ | Định nghĩa / Ý chính | Vị trí |\n| --- | --- | --- |"
        : "| Term | Definition / Key Idea | Location |\n| --- | --- | --- |";
    parts.push(
      `${header}\n${rows
        .slice(0, 30)
        .map((r) => `| **${r.term}** | ${r.def} | ${r.loc} |`)
        .join("\n")}`
    );
  }
  return parts.join("\n\n");
}

export function buildDeterministicMarkdown(params: {
  docTitle: string;
  format: SummaryFormat;
  locale: "vi" | "en";
  toc: TocItem[];
  concepts: Array<typeof schema.concepts.$inferSelect>;
  highlights: Array<typeof schema.highlights.$inferSelect>;
  chunkExcerpts: Array<{ unitIndex: number; unitLabel: string; content: string }>;
  semantics: ReturnType<typeof parseHighlightSemantics>;
}): string {
  const {
    docTitle,
    format,
    locale,
    toc,
    concepts,
    highlights,
    chunkExcerpts,
    semantics,
  } = params;
  const parts: string[] = [];

  const formatLabels: Record<SummaryFormat, { vi: string; en: string }> = {
    overview: { vi: "Tổng quan cục bộ", en: "Local Overview" },
    study_guide: { vi: "Hướng dẫn tự học", en: "Study Guide" },
    glossary: { vi: "Bảng thuật ngữ", en: "Glossary" },
    cheatsheet: { vi: "Tờ tóm tắt nhanh", en: "Cheat Sheet" },
  };
  parts.push(`# ${formatLabels[format][locale]} — ${docTitle}`);
  parts.push(
    locale === "vi"
      ? `_Tạo cục bộ tức thì (0-AI) từ Mục lục (${toc.length}), Khái niệm (${concepts.length}) và Highlights (${highlights.length})._`
      : `_Generated locally (0-AI) from Outline (${toc.length}), Concepts (${concepts.length}), and Highlights (${highlights.length})._`
  );

  if (format === "glossary") return buildGlossary(params, parts);

  if (format === "cheatsheet") {
    const examHls = highlights.filter(
      (h) => semantics[h.color as HighlightColor]?.role === "exam_focus"
    );
    const defHls = highlights.filter(
      (h) => semantics[h.color as HighlightColor]?.role === "definition"
    );
    if (examHls.length > 0) {
      parts.push(
        `## 🎯 ${locale === "vi" ? "Trọng tâm thi" : "Exam Focus"}\n` +
          examHls
            .slice(0, 12)
            .map((h) => `- **[${h.unitLabel || `#${h.unitIndex}`}]** ${h.selectedText.trim()}${h.note ? ` — *${h.note.trim()}*` : ""}`)
            .join("\n")
      );
    }
    if (concepts.length > 0 || defHls.length > 0) {
      const items = [
        ...concepts.slice(0, 12).map((c) => `- **${c.title}**: ${c.shortDefinition || c.sourceQuote || ""}`),
        ...defHls.slice(0, 8).map((h) => {
          const ext = extractTermAndDefinition(h.selectedText, h.note);
          return `- **${ext.term}**: ${ext.definition}`;
        }),
      ];
      parts.push(
        `## 📘 ${locale === "vi" ? "Định nghĩa cốt lõi" : "Core Definitions"}\n${items.join("\n")}`
      );
    }
    if (parts.length <= 2 && chunkExcerpts.length > 0) {
      const leads = chunkExcerpts
        .slice(0, 6)
        .flatMap((ch) =>
          extractLeadSentences(ch.content, 1).map((s) => `- **[${ch.unitLabel}]** ${s}`)
        );
      if (leads.length > 0) {
        parts.push(`## ⭐ ${locale === "vi" ? "Điểm tóm lược" : "Key Takeaways"}\n${leads.join("\n")}`);
      }
    }
    return parts.join("\n\n");
  }

  if (toc.length > 0) {
    parts.push(
      `## ${locale === "vi" ? "Cấu trúc tài liệu" : "Document Outline"}\n` +
        toc
          .slice(0, 16)
          .map((tItem) => `${"  ".repeat(Math.max(0, (tItem.level || 1) - 1))}- ${tItem.title} *(#${tItem.unitIndex})*`)
          .join("\n")
    );
  }

  if (highlights.length > 0) {
    const confusions = highlights.filter(
      (h) => semantics[h.color as HighlightColor]?.role === "confusion"
    );
    const others = highlights.filter(
      (h) => semantics[h.color as HighlightColor]?.role !== "confusion"
    );
    if (others.length > 0) {
      parts.push(
        `## ${locale === "vi" ? "Ý chính đã đánh dấu" : "Highlighted Key Points"}\n` +
          others
            .slice(0, 14)
            .map((h) => {
              const roleLabel = getHighlightRoleLabel(h.color as HighlightColor, locale, semantics);
              return `- **${roleLabel}** [${h.unitLabel || `#${h.unitIndex}`}]: ${h.selectedText.trim()}${h.note ? ` — *${h.note.trim()}*` : ""}`;
            })
            .join("\n")
      );
    }
    if (confusions.length > 0) {
      parts.push(
        `## ❓ ${locale === "vi" ? "Điểm chưa hiểu cần giải đáp" : "Open Questions / Confusions"}\n` +
          confusions
            .slice(0, 8)
            .map((h) => `- [${h.unitLabel || `#${h.unitIndex}`}] ${h.selectedText.trim()}${h.note ? ` — **${h.note.trim()}**` : ""}`)
            .join("\n")
      );
    }
  }

  if (concepts.length > 0) {
    parts.push(
      `## ${locale === "vi" ? "Khái niệm cần nắm vững" : "Concepts to Master"}\n` +
        concepts
          .slice(0, 12)
          .map((c) => `- **${c.title}**: ${c.shortDefinition || c.sourceQuote || ""}`)
          .join("\n")
    );
  }

  if (chunkExcerpts.length > 0) {
    const extracted = chunkExcerpts
      .slice(0, 6)
      .flatMap((ch) =>
        extractLeadSentences(ch.content, 2).map((s) => `- **[${ch.unitLabel}]** ${s}`)
      );
    if (extracted.length > 0) {
      parts.push(
        `## ${locale === "vi" ? "Câu trọng tâm trích xuất" : "Extracted Key Sentences"}\n${extracted.join("\n")}`
      );
    }
  }

  return parts.join("\n\n");
}
