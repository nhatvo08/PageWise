export const DEFAULT_PAGE_GAP_PX = 16;

export interface VirtualPageWindow {
  startPage: number; // 1-based inclusive
  endPage: number; // 1-based inclusive
  topSpacerPx: number;
  bottomSpacerPx: number;
  totalHeightPx: number;
}

export function getEstimatedPageHeight(
  pageNum: number,
  measuredHeights: Map<number, number>,
  defaultHeight: number
): number {
  return measuredHeights.get(pageNum) ?? defaultHeight;
}

/**
 * Computes vertical offset from the top of the virtual PDF stack to `pageNum` (1-based).
 */
export function computePageOffsetTop(
  pageNum: number,
  measuredHeights: Map<number, number>,
  defaultHeight: number,
  gapPx = DEFAULT_PAGE_GAP_PX
): number {
  const clamped = Math.max(1, pageNum);
  let y = 0;
  for (let p = 1; p < clamped; p++) {
    y += getEstimatedPageHeight(p, measuredHeights, defaultHeight) + gapPx;
  }
  return y;
}

/**
 * Computes the contiguous 1-based visible page range + spacer heights so long PDFs (500–1000+ pages)
 * scroll continuously while mounting only a small window of PDF.js canvases at once.
 */
export function computeVirtualPageWindow(opts: {
  numPages: number;
  scrollTop: number;
  viewportHeight: number;
  measuredHeights: Map<number, number>;
  defaultHeight: number;
  overscanPages?: number;
  gapPx?: number;
}): VirtualPageWindow {
  const {
    numPages,
    scrollTop,
    viewportHeight,
    measuredHeights,
    defaultHeight,
    overscanPages = 2,
    gapPx = DEFAULT_PAGE_GAP_PX,
  } = opts;

  if (numPages <= 0) {
    return {
      startPage: 1,
      endPage: 0,
      topSpacerPx: 0,
      bottomSpacerPx: 0,
      totalHeightPx: 0,
    };
  }

  const safeViewport = Math.max(320, viewportHeight);
  const viewTop = Math.max(0, scrollTop);
  const viewBottom = viewTop + safeViewport;

  const offsets: number[] = new Array(numPages + 1);
  let y = 0;
  let firstVisible = 1;
  let lastVisible = numPages;
  let foundFirst = false;

  for (let p = 1; p <= numPages; p++) {
    offsets[p] = y;
    const h = getEstimatedPageHeight(p, measuredHeights, defaultHeight);
    const pageBottom = y + h;

    if (!foundFirst && pageBottom >= viewTop) {
      firstVisible = p;
      foundFirst = true;
    }
    if (y <= viewBottom) {
      lastVisible = p;
    }
    y = pageBottom + gapPx;
  }

  if (!foundFirst) {
    firstVisible = numPages;
    lastVisible = numPages;
  }

  const totalHeightPx = Math.max(0, y - gapPx);
  const startPage = Math.max(1, firstVisible - overscanPages);
  const endPage = Math.min(numPages, lastVisible + overscanPages);

  const topSpacerPx = offsets[startPage] || 0;
  let endBottom = offsets[endPage] || 0;
  endBottom += getEstimatedPageHeight(endPage, measuredHeights, defaultHeight);
  const bottomSpacerPx = Math.max(0, totalHeightPx - endBottom);

  return {
    startPage,
    endPage,
    topSpacerPx,
    bottomSpacerPx,
    totalHeightPx,
  };
}
