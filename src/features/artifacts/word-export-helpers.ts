import {
  AlignmentType,
  BorderStyle,
  ImageRun,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from "docx";
import type { PageSetup } from "./word-source";

export const WORD_ALIGN_MAP = {
  left: AlignmentType.LEFT,
  right: AlignmentType.RIGHT,
  center: AlignmentType.CENTER,
  justify: AlignmentType.JUSTIFIED,
};

export const CALLOUT_DOCX_STYLES: Record<string, { border: string; fill: string }> = {
  note: { border: "6366F1", fill: "EEF2FF" },
  info: { border: "3B82F6", fill: "EFF6FF" },
  tip: { border: "16A34A", fill: "F0FDF4" },
  warning: { border: "D97706", fill: "FFFBEB" },
};

export const DOCX_NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

export function buildImageParagraphs(el: HTMLElement, maxWidthPx: number): Paragraph[] {
  const img = el.querySelector("img");
  const src = img?.getAttribute("src") ?? "";
  const caption = el.querySelector("figcaption")?.textContent?.trim() ?? "";
  const alignAttr = el.getAttribute("data-align") || "center";
  const alignment = WORD_ALIGN_MAP[alignAttr as keyof typeof WORD_ALIGN_MAP] ?? AlignmentType.CENTER;
  const widthPct = Math.max(15, Math.min(100, Number(el.getAttribute("data-width")) || 80));
  const out: Paragraph[] = [];

  const match = /^data:image\/(png|jpeg|jpg|gif);base64,([a-z0-9+/=]+)$/i.exec(src.trim());
  if (match) {
    const rawType = match[1].toLowerCase();
    const type = (rawType === "jpeg" ? "jpg" : rawType) as "png" | "jpg" | "gif";
    const data = Buffer.from(match[2], "base64");
    const targetW = Math.max(60, Math.round((maxWidthPx * widthPct) / 100));
    const targetH = Math.max(40, Math.round(targetW * 0.6));
    out.push(
      new Paragraph({
        alignment,
        spacing: { before: 120, after: caption ? 40 : 120 },
        children: [
          new ImageRun({
            type,
            data,
            transformation: { width: targetW, height: targetH },
          }),
        ],
      }),
    );
  } else if (src) {
    out.push(
      new Paragraph({
        alignment,
        children: [
          new TextRun({ text: `[Image: ${img?.getAttribute("alt") || src}]`, italics: true, color: "64748B" }),
        ],
      }),
    );
  }
  if (caption) {
    out.push(
      new Paragraph({
        alignment,
        spacing: { after: 140 },
        children: [new TextRun({ text: caption, italics: true, size: 18, color: "64748B" })],
      }),
    );
  }
  return out;
}

export function buildHeaderFooterZone(
  left: string,
  center: string | undefined,
  right: string | undefined,
  numbered: boolean,
  numberFormat: PageSetup["numberFormat"],
): (Paragraph | Table)[] {
  const numRuns: ParagraphChild[] = numbered
    ? numberFormat === "page-of-total"
      ? [new TextRun({ children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES] })]
      : [new TextRun({ children: [PageNumber.CURRENT] })]
    : [];

  if (!center && !right) {
    return [
      new Paragraph({
        children: [new TextRun(left), ...(numbered ? [new TextRun("  "), ...numRuns] : [])],
      }),
    ];
  }

  const rightChildren: ParagraphChild[] = [];
  if (right) rightChildren.push(new TextRun(right));
  if (numbered) {
    if (right) rightChildren.push(new TextRun("  "));
    rightChildren.push(...numRuns);
  }

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: DOCX_NO_BORDERS,
              width: { size: 33, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [new TextRun(left)] })],
            }),
            new TableCell({
              borders: DOCX_NO_BORDERS,
              width: { size: 34, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun(center ?? "")] })],
            }),
            new TableCell({
              borders: DOCX_NO_BORDERS,
              width: { size: 33, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: rightChildren })],
            }),
          ],
        }),
      ],
    }),
  ];
}
