import { describe, it, expect } from "vitest";
import {
  findFuzzyTextOffsets,
  mergeAdjacentNormalizedRects,
  parseHighlightLocator,
} from "@/components/viewer/highlight-locator";
import {
  computePageOffsetTop,
  computeVirtualPageWindow,
} from "@/components/viewer/pdf-virtual-layout";

describe("highlight-locator utilities", () => {
  it("merges adjacent horizontal rects on the same visual line while keeping separate lines distinct", () => {
    const merged = mergeAdjacentNormalizedRects([
      { x: 0.1, y: 0.2, w: 0.2, h: 0.02 },
      { x: 0.305, y: 0.201, w: 0.25, h: 0.02 },
      { x: 0.1, y: 0.25, w: 0.4, h: 0.02 },
    ]);

    expect(merged).toHaveLength(2);
    expect(merged[0].x).toBeCloseTo(0.1, 3);
    expect(merged[0].w).toBeCloseTo(0.455, 3);
    expect(merged[1].y).toBeCloseTo(0.25, 3);
  });

  it("parses valid text/area locators and safely returns null for legacy '{}' or invalid JSON", () => {
    expect(parseHighlightLocator("{}")).toBeNull();
    expect(parseHighlightLocator("")).toBeNull();
    expect(parseHighlightLocator("not-json")).toBeNull();

    const areaJson = JSON.stringify({
      version: 1,
      kind: "area",
      rects: [{ x: 0.15, y: 0.3, w: 0.5, h: 0.25 }],
      quote: { exact: "Figure 2: Attention mechanism" },
    });
    const parsed = parseHighlightLocator(areaJson);
    expect(parsed).not.toBeNull();
    expect(parsed?.kind).toBe("area");
    expect(parsed?.rects).toHaveLength(1);
    expect(parsed?.rects?.[0].w).toBeCloseTo(0.5, 4);
  });

  it("matches text across irregular PDF whitespace/newlines and falls back to sub-phrases for long snippets", () => {
    const haystack =
      "Transformers   rely\nentirely on self-attention mechanisms to compute representations of input and output sequences without recurrence.";

    const exact = findFuzzyTextOffsets(
      haystack,
      "rely entirely on self-attention mechanisms"
    );
    expect(exact).toHaveLength(1);
    const matchedSlice = haystack.slice(exact[0].start, exact[0].end);
    expect(matchedSlice).toContain("rely");
    expect(matchedSlice).toContain("mechanisms");

    // Simulate a minor hyphenation artifact in a long citation snippet
    const fuzzyLong = findFuzzyTextOffsets(
      haystack,
      "Transformers rely entirely on self-attention mechanisms to compute representa-tions of input"
    );
    expect(fuzzyLong.length).toBeGreaterThan(0);
  });
});

describe("pdf-virtual-layout continuous scrolling", () => {
  it("computes bounded visible windows and accurate offsets for 1,000-page PDFs", () => {
    const measured = new Map<number, number>([
      [1, 900],
      [2, 900],
      [500, 1000],
    ]);

    const offsetPage500 = computePageOffsetTop(500, measured, 850, 16);
    expect(offsetPage500).toBeGreaterThan(400_000);

    const win = computeVirtualPageWindow({
      numPages: 1000,
      scrollTop: offsetPage500,
      viewportHeight: 900,
      measuredHeights: measured,
      defaultHeight: 850,
      overscanPages: 2,
    });

    expect(win.startPage).toBeLessThanOrEqual(500);
    expect(win.endPage).toBeGreaterThanOrEqual(500);
    // Only a small bounded window of canvases should be mounted at any scroll offset
    expect(win.endPage - win.startPage + 1).toBeLessThanOrEqual(8);
    expect(win.topSpacerPx).toBeGreaterThan(0);
    expect(win.bottomSpacerPx).toBeGreaterThan(0);
  });
});
