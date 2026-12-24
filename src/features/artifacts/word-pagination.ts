import type { PageMargins } from "./word-source";

export interface WordPageMetrics {
  pageHeight: number;
  margin: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  gap: number;
}

export interface WordBlockMeasure {
  pos: number;
  nodeSize: number;
  isPageBreak: boolean;
  height: number;
  marginTop: number;
  marginBottom: number;
  keepWithNext?: boolean;
}

export interface WordPaginationPlan {
  pageCount: number;
  spacers: { pos: number; height: number }[];
  breaks: { pos: number; nodeSize: number; height: number }[];
  blockPages: { from: number; to: number; page: number }[];
}

export const WORD_PAGE_GAP = 20;

export function wordPageMetrics(
  paperWidthPx: number,
  pageWidthMm: number,
  pageHeightMm: number,
  marginMm: number | PageMargins,
  gap = WORD_PAGE_GAP,
): WordPageMetrics {
  const safeWidth = paperWidthPx > 0 ? paperWidthPx : Math.round((pageWidthMm * 96) / 25.4);
  const pageHeight = Math.max(160, Math.round(safeWidth * (pageHeightMm / pageWidthMm)));
  const toPx = (mm: number) =>
    Math.max(12, Math.min(Math.floor(pageHeight / 3), Math.round(safeWidth * (mm / pageWidthMm))));
  const margins: PageMargins =
    typeof marginMm === "number"
      ? { top: marginMm, bottom: marginMm, left: marginMm, right: marginMm }
      : marginMm;
  const marginTop = toPx(margins.top);
  const marginBottom = toPx(margins.bottom);
  const marginLeft = toPx(margins.left);
  const marginRight = toPx(margins.right);
  return {
    pageHeight,
    margin: marginTop,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    gap,
  };
}

export function computeWordPagination(
  blocks: WordBlockMeasure[],
  metrics: WordPageMetrics,
): WordPaginationPlan {
  const { pageHeight, gap } = metrics;
  const marginTop = metrics.marginTop ?? metrics.margin;
  const marginBottom = metrics.marginBottom ?? metrics.margin;
  const stride = pageHeight + gap;
  const bodyHeight = Math.max(40, pageHeight - marginTop - marginBottom);
  const spacers: { pos: number; height: number }[] = [];
  const breaks: { pos: number; nodeSize: number; height: number }[] = [];
  const blockPages: { from: number; to: number; page: number }[] = [];

  let pageIndex = 0;
  let y = 0;
  let prevMarginBottom = 0;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const pageBodyStart = pageIndex * stride;
    const pageBodyEnd = pageBodyStart + bodyHeight;

    if (block.isPageBreak) {
      while (y + prevMarginBottom > pageIndex * stride + bodyHeight + 1) {
        pageIndex++;
      }
      const nextPage = pageIndex + 1;
      const nextBodyStart = nextPage * stride;
      const breakHeight = Math.max(24, Math.round(nextBodyStart - (y + prevMarginBottom)));
      breaks.push({ pos: block.pos, nodeSize: block.nodeSize, height: breakHeight });
      blockPages.push({ from: block.pos, to: block.pos + block.nodeSize, page: nextPage + 1 });
      pageIndex = nextPage;
      y = nextBodyStart;
      prevMarginBottom = 0;
      continue;
    }

    const atPageTop = y <= pageBodyStart + 0.5;
    const gapBefore = atPageTop ? block.marginTop : Math.max(prevMarginBottom, block.marginTop);
    const blockTop = y + gapBefore;
    const blockBottom = blockTop + block.height;

    // Prevent orphaned headings: if keepWithNext is set and the next block won't fit on this page,
    // push this heading onto the next page together with its following block.
    let forceNextPage = false;
    if (block.keepWithNext && !atPageTop && blockBottom <= pageBodyEnd + 1) {
      const next = blocks[i + 1];
      if (next && !next.isPageBreak) {
        const nextGap = Math.max(block.marginBottom, next.marginTop);
        const nextBottom = blockBottom + nextGap + Math.min(next.height, bodyHeight * 0.45);
        if (nextBottom > pageBodyEnd + 1) {
          forceNextPage = true;
        }
      }
    }

    if ((blockBottom > pageBodyEnd + 1 || forceNextPage) && !atPageTop) {
      const nextPage = pageIndex + 1;
      const nextBodyStart = nextPage * stride;
      const spacerHeight = Math.max(0, Math.round(nextBodyStart - (y + prevMarginBottom) - block.marginTop));
      spacers.push({ pos: block.pos, height: spacerHeight });
      pageIndex = nextPage;
      blockPages.push({ from: block.pos, to: block.pos + block.nodeSize, page: pageIndex + 1 });
      const placedBottom = nextBodyStart + block.height;
      while (placedBottom > pageIndex * stride + bodyHeight + 1) {
        pageIndex++;
      }
      y = placedBottom;
      prevMarginBottom = block.marginBottom;
    } else {
      blockPages.push({ from: block.pos, to: block.pos + block.nodeSize, page: pageIndex + 1 });
      while (blockBottom > pageIndex * stride + bodyHeight + 1) {
        pageIndex++;
      }
      y = blockBottom;
      prevMarginBottom = block.marginBottom;
    }
  }

  return { pageCount: Math.max(1, pageIndex + 1), spacers, breaks, blockPages };
}

export function pageAtPosition(plan: WordPaginationPlan, pos: number): number {
  let page = 1;
  for (const item of plan.blockPages) {
    if (pos >= item.from && pos <= item.to) return item.page;
    if (item.from <= pos) page = item.page;
  }
  return Math.min(plan.pageCount, Math.max(1, page));
}
