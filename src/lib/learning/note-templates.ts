import type { Locale } from "@/lib/i18n/translations";
import type {
  HighlightItem,
  NoteCategory,
  NoteItem,
  NoteSourceType,
} from "@/components/viewer/types";
import { safeJsonParse } from "@/lib/utils";

export function serializeNoteRow(
  row: {
    id: string;
    documentId: string | null;
    folderId?: string | null;
    title: string;
    content: string;
    category: string;
    tagsJson: string;
    aliasesJson?: string;
    propertiesJson?: string;
    dailyDate?: string | null;
    unitIndex: number | null;
    unitLabel: string;
    isPinned: number;
    sourceType: string;
    createdAt: number;
    updatedAt: number;
  },
  documentTitle?: string,
  counts?: { backlinkCount?: number; outgoingLinkCount?: number }
): NoteItem {
  return {
    id: row.id,
    documentId: row.documentId ?? null,
    ...(documentTitle !== undefined ? { documentTitle } : {}),
    folderId: row.folderId ?? null,
    title: row.title,
    content: row.content,
    category: row.category as NoteCategory,
    tags: safeJsonParse<string[]>(row.tagsJson, []),
    aliases: safeJsonParse<string[]>(row.aliasesJson ?? "[]", []),
    properties: safeJsonParse<Record<string, string>>(row.propertiesJson ?? "{}", {}),
    dailyDate: row.dailyDate ?? null,
    unitIndex: row.unitIndex ?? null,
    unitLabel: row.unitLabel,
    isPinned: Boolean(row.isPinned),
    sourceType: row.sourceType as NoteSourceType,
    ...(counts?.backlinkCount !== undefined
      ? { backlinkCount: counts.backlinkCount }
      : {}),
    ...(counts?.outgoingLinkCount !== undefined
      ? { outgoingLinkCount: counts.outgoingLinkCount }
      : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface NoteTemplate {
  id: "blank" | "cornell" | "feynman" | "chapter_summary" | "qa";
  label: Record<Locale, string>;
  description: Record<Locale, string>;
  defaultCategory: NoteCategory;
  defaultTitle: Record<Locale, string>;
  content: Record<Locale, string>;
}

export const NOTE_CATEGORY_META: Record<
  NoteCategory,
  { color: string; label: Record<Locale, string> }
> = {
  general: {
    color: "#64748b",
    label: { vi: "Tự do", en: "General" },
  },
  key_idea: {
    color: "#2563eb",
    label: { vi: "Ý chính", en: "Key Idea" },
  },
  question: {
    color: "#d97706",
    label: { vi: "Câu hỏi", en: "Question" },
  },
  review: {
    color: "#db2777",
    label: { vi: "Cần ôn", en: "To Review" },
  },
};

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "blank",
    label: { vi: "Ghi chú trống", en: "Blank Note" },
    description: {
      vi: "Trang trống tự do viết theo ý bạn",
      en: "Start from a clean slate",
    },
    defaultCategory: "general",
    defaultTitle: { vi: "", en: "" },
    content: { vi: "", en: "" },
  },
  {
    id: "cornell",
    label: { vi: "Cornell Notes", en: "Cornell Notes" },
    description: {
      vi: "Chia Từ khóa/Câu hỏi, Ghi chép chính và Tóm tắt cuối bài",
      en: "Cues/Questions, Main Notes, and Summary",
    },
    defaultCategory: "key_idea",
    defaultTitle: { vi: "Cornell Notes — ", en: "Cornell Notes — " },
    content: {
      vi: `## Từ khóa & Câu hỏi gợi nhớ
- Khái niệm cốt lõi là gì?
- Tại sao ý này quan trọng?

## Ghi chép chính
- 

## Tóm tắt (2–3 câu)
> `,
      en: `## Cues & Key Questions
- What is the core concept?
- Why does this matter?

## Main Notes
- 

## Summary (2–3 sentences)
> `,
    },
  },
  {
    id: "feynman",
    label: { vi: "Feynman (Tự diễn giải)", en: "Feynman Technique" },
    description: {
      vi: "Diễn giải lại bằng lời của mình để kiểm tra độ hiểu sâu",
      en: "Explain in your own simple words to uncover knowledge gaps",
    },
    defaultCategory: "review",
    defaultTitle: { vi: "Feynman — ", en: "Feynman — " },
    content: {
      vi: `## Khái niệm cần hiểu


## Giải thích bằng lời của tôi (như giải thích cho người mới)


## Chỗ còn mơ hồ / cần tra cứu thêm
- [ ] 

## Ví dụ thực tế hoặc ẩn dụ
- `,
      en: `## Concept to Master


## Explanation in My Own Simple Words


## Gaps & Confusing Parts
- [ ] 

## Concrete Example or Analogy
- `,
    },
  },
  {
    id: "chapter_summary",
    label: { vi: "Tóm tắt chương / mục", en: "Chapter / Section Summary" },
    description: {
      vi: "Tổng hợp luận điểm chính, công thức/khái niệm và hành động áp dụng",
      en: "Key takeaways, concepts, and actionable items",
    },
    defaultCategory: "key_idea",
    defaultTitle: { vi: "Tóm tắt — ", en: "Summary — " },
    content: {
      vi: `## 3 ý quan trọng nhất
1. 
2. 
3. 

## Khái niệm / Công thức cần nhớ
- 

## Liên hệ & Áp dụng
- [ ] `,
      en: `## Top 3 Takeaways
1. 
2. 
3. 

## Key Concepts / Formulas
- 

## Connections & Action Items
- [ ] `,
    },
  },
  {
    id: "qa",
    label: { vi: "Câu hỏi & Trả lời (Q&A)", en: "Q&A Study Sheet" },
    description: {
      vi: "Ghi chép dạng hỏi đáp, dễ chuyển thành Flashcard sau này",
      en: "Question-and-answer format, easy to turn into Flashcards",
    },
    defaultCategory: "question",
    defaultTitle: { vi: "Hỏi & Đáp — ", en: "Q&A — " },
    content: {
      vi: `### Q1: 
**A:** 

### Q2: 
**A:** `,
      en: `### Q1: 
**A:** 

### Q2: 
**A:** `,
    },
  },
];

export function mergeHighlightsToMarkdown(
  highlights: Pick<
    HighlightItem,
    "selectedText" | "note" | "unitIndex" | "unitLabel" | "color" | "createdAt"
  >[],
  locale: Locale = "vi"
): string {
  const sorted = [...highlights].sort(
    (a, b) => a.unitIndex - b.unitIndex || a.createdAt - b.createdAt
  );

  const lines: string[] = [];
  let lastUnit = -1;

  for (const hl of sorted) {
    const label = hl.unitLabel || `${locale === "vi" ? "Mục" : "Section"} ${hl.unitIndex}`;
    if (hl.unitIndex !== lastUnit) {
      if (lines.length > 0) lines.push("");
      lines.push(`### [[unit:${hl.unitIndex}|${label}]]`);
      lines.push("");
      lastUnit = hl.unitIndex;
    }

    lines.push(`> ${hl.selectedText.replace(/\n/g, "\n> ")}`);
    if (hl.note.trim()) {
      lines.push("");
      lines.push(hl.note.trim());
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}
