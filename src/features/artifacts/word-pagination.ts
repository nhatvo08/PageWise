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

export type WordSpacerKind = "block" | "inline" | "table-row";

export interface WordChildMeasure {
  pos: number;
  offsetTop: number;
  height: number;
  kind?: WordSpacerKind;
}

export interface WordBlockMeasure {
  pos: number;
  nodeSize: number;
  isPageBreak: boolean;
  height: number;
  marginTop: number;
  marginBottom: number;
  keepWithNext?: boolean;
  children?: WordChildMeasure[];
}

export interface WordPaginationSpacer {
  pos: number;
  height: number;
  kind?: WordSpacerKind;
}

export interface WordPaginationPlan {
  pageCount: number;
  spacers: WordPaginationSpacer[];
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
  const spacers: WordPaginationSpacer[] = [];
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
    let blockTop = y + gapBefore;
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

    const children = block.children;
    const canSplitInside = Boolean(children && children.length > 1 && blockBottom > pageBodyEnd + 1);
    // If a splittable block's first child won't even fit on the current page (or the whole block fits on a fresh page),
    // push the entire block to the next page first for cleaner layout.
    const firstChildFitsHere =
      canSplitInside && blockTop + children![0].offsetTop + children![0].height <= pageBodyEnd + 1;
    const shouldPushWholeBlock =
      !atPageTop &&
      (forceNextPage || (blockBottom > pageBodyEnd + 1 && (block.height <= bodyHeight || !firstChildFitsHere)));

    if (shouldPushWholeBlock) {
      const nextPage = pageIndex + 1;
      const nextBodyStart = nextPage * stride;
      const spacerHeight = Math.max(0, Math.round(nextBodyStart - (y + prevMarginBottom) - block.marginTop));
      spacers.push({ pos: block.pos, height: spacerHeight, kind: "block" });
      pageIndex = nextPage;
      blockTop = nextBodyStart;
    }

    const startPage = pageIndex + 1;
    let extraOffset = 0;

    if (children && children.length > 1 && blockTop + block.height > pageIndex * stride + bodyHeight + 1) {
      for (let cIdx = 0; cIdx < children.length; cIdx++) {
        const child = children[cIdx];
        const childTop = blockTop + child.offsetTop + extraOffset;
        const childBottom = childTop + child.height;
        const currentPageStart = pageIndex * stride;
        const currentPageEnd = currentPageStart + bodyHeight;

        if (childBottom > currentPageEnd && childTop > currentPageStart + 0.5) {
          pageIndex++;
          const nextBodyStart = pageIndex * stride;
          const spacerHeight = Math.max(0, Math.round(nextBodyStart - childTop));
          if (spacerHeight > 0) {
            spacers.push({ pos: child.pos, height: spacerHeight, kind: child.kind ?? "block" });
            extraOffset += spacerHeight;
          }
        }
        const settledBottom = blockTop + child.offsetTop + extraOffset + child.height;
        while (settledBottom > pageIndex * stride + bodyHeight + 1) {
          pageIndex++;
        }
      }
    }

    blockPages.push({ from: block.pos, to: block.pos + block.nodeSize, page: startPage });
    const placedBottom = blockTop + block.height + extraOffset;
    while (placedBottom > pageIndex * stride + bodyHeight + 1) {
      pageIndex++;
    }
    y = Math.max(placedBottom, pageIndex * stride);
    prevMarginBottom = block.marginBottom;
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
