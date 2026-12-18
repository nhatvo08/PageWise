import type { SupportedFileType } from "@/lib/adapters/types";
import { matchHeadingPattern } from "@/lib/adapters/section-detector";

export interface UnitDigestEntry {
  unitIndex: number;
  unitLabel: string;
  heading: string;
  sampleLines: string[];
}

/**
 * Extracts a compact structural digest from a document's units (~18k chars max)
 * prioritizing units with structural/heading candidates across the entire document
 * so an LLM does not blindly skip chapters on long books (>160 units).
 */
export function buildDocumentOutlineDigest(
  entries: UnitDigestEntry[],
  maxChars = 18000
): string {
  if (entries.length === 0) return "";

  const maxUnits = 160;
  let selected: UnitDigestEntry[];

  if (entries.length <= maxUnits) {
    selected = entries;
  } else {
    // 1) Always keep first, last, and any unit containing a heading pattern candidate
    const chosenIndices = new Set<number>([0, entries.length - 1]);
    for (let i = 1; i < entries.length - 1; i++) {
      const e = entries[i];
      const hasHeadingSignal =
        Boolean(e.heading.trim()) ||
        e.sampleLines.some(
          (l) => l.length <= 105 && matchHeadingPattern(l, { allowAllCaps: true }).matched
        );
      if (hasHeadingSignal) {
        chosenIndices.add(i);
      }
    }

    // 2) Fill remaining slots evenly across the document, or thin evenly if too many candidates
    const sortedCandidates = Array.from(chosenIndices).sort((a, b) => a - b);
    if (sortedCandidates.length <= maxUnits) {
      const step = Math.max(1, Math.ceil(entries.length / maxUnits));
      for (let i = 0; i < entries.length && chosenIndices.size < maxUnits; i += step) {
        chosenIndices.add(i);
      }
      selected = Array.from(chosenIndices)
        .sort((a, b) => a - b)
        .map((i) => entries[i]);
    } else {
      const step = (sortedCandidates.length - 1) / (maxUnits - 1);
      const picked: UnitDigestEntry[] = [];
      const seen = new Set<number>();
      for (let i = 0; i < maxUnits; i++) {
        const idx = sortedCandidates[Math.round(i * step)];
        if (idx !== undefined && !seen.has(idx)) {
          seen.add(idx);
          picked.push(entries[idx]);
        }
      }
      selected = picked;
    }
  }

  const perUnitBudget = Math.max(85, Math.floor(maxChars / Math.max(1, selected.length)));
  const lines: string[] = [];
  let totalLen = 0;

  for (const entry of selected) {
    const header = `[#${entry.unitIndex} | ${entry.unitLabel}]`;
    const body = entry.sampleLines
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" | ")
      .slice(0, perUnitBudget);
    const block = `${header} ${body}`;
    if (totalLen + block.length + 1 > maxChars && lines.length > 0) break;
    lines.push(block);
    totalLen += block.length + 1;
  }

  return lines.join("\n");
}

export function buildAiTocPrompts(params: {
  title: string;
  fileType: SupportedFileType;
  totalUnits: number;
  digest: string;
  locale?: "vi" | "en";
}): { system: string; prompt: string } {
  const isVi = params.locale !== "en";

  const system = isVi
    ? `Bạn là chuyên gia phân tích cấu trúc tài liệu đa lĩnh vực (giáo trình, bài báo học thuật, văn bản pháp luật Việt Nam, báo cáo kỹ thuật, slide bài giảng, sách).
Nhiệm vụ của bạn là trích xuất Mục lục phân cấp chính xác từ bản tóm tắt các trang/mục của tài liệu.
Quy tắc bắt buộc:
- Chỉ trả về JSON hợp lệ theo dạng {"items":[{"title":"...","unitIndex":1,"level":1}]} — không kèm giải thích hay markdown fence.
- "level" nằm trong 1..4 (1 = Phần/Chương lớn, 2 = Mục chính, 3 = Mục nhỏ/Điều, 4 = Tiểu mục). Không nhảy cóc cấp bất hợp lý.
- "unitIndex" PHẢI là số nguyên từ 1 đến ${params.totalUnits}, khớp đúng với số [#N] nơi tiêu đề xuất hiện.
- Giữ nguyên ngôn ngữ gốc của tiêu đề trong tài liệu (không dịch sang ngôn ngữ khác).
- KHÔNG đưa câu văn dài, số trang, tiêu đề đầu/chân trang lặp lại, hay mục liệt kê thông thường vào mục lục.
- Giữ tiêu đề ngắn gọn, sạch sẽ (<= 120 ký tự), loại bỏ dấu chấm dẫn "... 15".`
    : `You are an expert document structure analyzer across academic papers, textbooks, legal documents, technical specs, slide decks, and books.
Extract a clean hierarchical Table of Contents from the provided unit digest.
Strict rules:
- Return ONLY raw valid JSON matching {"items":[{"title":"...","unitIndex":1,"level":1}]} with NO markdown fences or commentary.
- "level" must be an integer 1..4 (1 = Part/Chapter, 2 = Major Section, 3 = Subsection, 4 = Sub-subsection).
- "unitIndex" MUST be an integer between 1 and ${params.totalUnits}, matching the [#N] unit where the heading appears.
- Preserve the document's original language for heading titles.
- Exclude prose sentences, repeated running headers/footers, page numbers, and plain bullet lists.
- Keep titles concise (<= 120 chars) without dot-leader page numbers.`;

  const prompt = `Document Title: ${params.title}
Format: ${params.fileType.toUpperCase()}
Total Units: ${params.totalUnits}

UNIT DIGEST:
${params.digest}

Return the hierarchical Table of Contents JSON now:`;

  return { system, prompt };
}
