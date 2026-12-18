import { describe, it, expect } from "vitest";
import {
  buildActiveHeadingPaths,
  buildNormalizedToc,
  detectRepeatedHeadersFooters,
  isLikelyFalsePositive,
  matchHeadingPattern,
  normalizeTocLevels,
  parsePrintedTocPages,
  type HeadingCandidate,
} from "@/lib/adapters/section-detector";
import {
  buildPageVisualLines,
  computeBodyFontSize,
  detectPdfStructureToc,
} from "@/lib/adapters/pdf-layout";

describe("Multi-genre section detection engine", () => {
  it("recognizes academic, VN legal, technical, and literary heading patterns", () => {
    // Academic
    const abs = matchHeadingPattern("Abstract");
    expect(abs.matched).toBe(true);
    expect(abs.genreHint).toBe("academic");

    const dec = matchHeadingPattern("2.1.3 Attention Complexity");
    expect(dec.matched).toBe(true);
    expect(dec.rank).toBe(3);

    // Vietnamese legal hierarchy
    const part = matchHeadingPattern("Phần thứ nhất: Quy định chung");
    const chap = matchHeadingPattern("Chương I: Những quy định chung");
    const sec = matchHeadingPattern("Mục 1: Phạm vi điều chỉnh");
    const art = matchHeadingPattern("Điều 1. Phạm vi áp dụng");
    expect(part.category).toBe("legal_part");
    expect(chap.category).toBe("legal_chapter");
    expect(sec.category).toBe("legal_section");
    expect(art.category).toBe("legal_article");

    // Technical / Business
    const exec = matchHeadingPattern("Executive Summary");
    expect(exec.matched).toBe(true);
    expect(exec.genreHint).toBe("technical");

    // Literary & ALL-CAPS
    const lit = matchHeadingPattern("Lời nói đầu");
    expect(lit.matched).toBe(true);
    expect(lit.genreHint).toBe("literary");

    const caps = matchHeadingPattern("OVERVIEW OF SYSTEM DESIGN", {
      allowAllCaps: true,
    });
    expect(caps.matched).toBe(true);
    expect(caps.category).toBe("all_caps");
  });

  it("filters false positives (page numbers, dates, citations, captions, long prose)", () => {
    expect(isLikelyFalsePositive("12")).toBe(true);
    expect(isLikelyFalsePositive("Trang 5/20")).toBe(true);
    expect(isLikelyFalsePositive("14/12/2026")).toBe(true);
    expect(isLikelyFalsePositive("[1] Vaswani et al. Attention is all you need.")).toBe(true);
    expect(isLikelyFalsePositive("Figure 2.1: Training loss curve")).toBe(true);
    expect(isLikelyFalsePositive("https://example.com/paper")).toBe(true);
    expect(
      isLikelyFalsePositive(
        "This is a very long regular body paragraph sentence that ends with a period and should never be classified as a heading."
      )
    ).toBe(true);
  });

  it("assigns proper VN legal hierarchy levels and normalizes skipped depths", () => {
    const candidates: HeadingCandidate[] = [
      {
        title: "Phần I: Quy định chung",
        unitIndex: 1,
        rawLevel: 1,
        pattern: matchHeadingPattern("Phần I: Quy định chung"),
        source: "structure",
      },
      {
        title: "Chương I: Nguyên tắc",
        unitIndex: 1,
        rawLevel: 1,
        pattern: matchHeadingPattern("Chương I: Nguyên tắc"),
        source: "structure",
      },
      {
        title: "Mục 1: Phạm vi",
        unitIndex: 2,
        rawLevel: 2,
        pattern: matchHeadingPattern("Mục 1: Phạm vi"),
        source: "structure",
      },
      {
        title: "Điều 1. Giải thích từ ngữ",
        unitIndex: 2,
        rawLevel: 3,
        pattern: matchHeadingPattern("Điều 1. Giải thích từ ngữ"),
        source: "structure",
      },
    ];

    const toc = buildNormalizedToc(candidates, "law");
    expect(toc.map((t) => t.level)).toEqual([1, 2, 3, 4]);

    // Skipped levels [1, 4] normalize cleanly to [1, 2]
    const compressed = normalizeTocLevels([
      { id: "a", title: "Top", unitIndex: 1, level: 1 },
      { id: "b", title: "Deep", unitIndex: 2, level: 4 },
    ]);
    expect(compressed.map((t) => t.level)).toEqual([1, 2]);
  });

  it("parses printed Table of Contents pages and calibrates physical page offset", () => {
    // Physical pages:
    // 1: Cover
    // 2: Mục lục (logical page 1 -> physical page 4 => offset +3)
    // 3: Lời tựa
    // 4: Chương 1: Nhập môn Học máy
    // 5: 1.1 Hồi quy tuyến tính
    // 6: Chương 2: Mạng nơ-ron
    const pageLines = [
      ["GIÁO TRÌNH HỌC MÁY"],
      [
        "MỤC LỤC",
        "Chương 1: Nhập môn Học máy .......... 1",
        "1.1 Hồi quy tuyến tính .............. 2",
        "Chương 2: Mạng nơ-ron ............... 3",
      ],
      ["Lời tựa của tác giả", "Cuốn sách này dành cho sinh viên."],
      ["Chương 1: Nhập môn Học máy", "Học máy là một nhánh của trí tuệ nhân tạo."],
      ["1.1 Hồi quy tuyến tính", "Mô hình dự đoán giá trị liên tục."],
      ["Chương 2: Mạng nơ-ron", "Perceptron đa tầng và lan truyền ngược."],
    ];
    const pageTexts = pageLines.map((ls) => ls.join("\n"));

    const parsed = parsePrintedTocPages(pageLines, pageTexts);
    expect(parsed).not.toBeNull();
    expect(parsed!.calibratedOffset).toBe(3);
    expect(parsed!.entries).toHaveLength(3);
    expect(parsed!.entries[0]).toMatchObject({
      title: "Chương 1: Nhập môn Học máy",
      logicalPage: 4,
      level: 1,
    });
    expect(parsed!.entries[1]).toMatchObject({
      title: "1.1 Hồi quy tuyến tính",
      logicalPage: 5,
      level: 2,
    });
    expect(parsed!.entries[2]).toMatchObject({
      title: "Chương 2: Mạng nơ-ron",
      logicalPage: 6,
      level: 1,
    });
  });

  it("detects repeated running headers/footers and builds active heading paths", () => {
    const pages = [
      ["PageWise Technical Report", "Chapter 1: Intro", "Body line", "Page 1"],
      ["PageWise Technical Report", "More text", "Body line", "Page 2"],
      ["PageWise Technical Report", "Chapter 2: Core", "Body line", "Page 3"],
      ["PageWise Technical Report", "Details", "Body line", "Page 4"],
    ];
    const repeated = detectRepeatedHeadersFooters(pages);
    expect(repeated.has("pagewise technical report")).toBe(true);
    expect(repeated.has("page #")).toBe(true);

    const paths = buildActiveHeadingPaths(4, [
      { id: "1", title: "Chapter 1: Intro", unitIndex: 1, level: 1 },
      { id: "2", title: "1.1 Scope", unitIndex: 2, level: 2 },
      { id: "3", title: "Chapter 2: Core", unitIndex: 3, level: 1 },
    ]);
    expect(paths.get(1)).toBe("Chapter 1: Intro");
    expect(paths.get(2)).toBe("Chapter 1: Intro › 1.1 Scope");
    expect(paths.get(3)).toBe("Chapter 2: Core");
    expect(paths.get(4)).toBe("Chapter 2: Core");
  });

  it("detects headings from PDF visual typography while stripping running headers", () => {
    const makePage = (pageNum: number, heading: string, subheading?: string) => {
      const items = [
        // Running header at top (small font)
        { str: "Distributed Systems Handbook", transform: [9, 0, 0, 9, 50, 780], width: 140, fontName: "F1" },
        // Large bold heading
        { str: heading, transform: [18, 0, 0, 18, 50, 720], width: 260, fontName: "F1-Bold" },
        // Body text (11pt)
        { str: "This paragraph explains the core concepts in sufficient detail so that eleven point is clearly the dominant body font size across the document.", transform: [11, 0, 0, 11, 50, 680], width: 460, fontName: "F1" },
        ...(subheading
          ? [
              { str: subheading, transform: [14, 0, 0, 14, 50, 620], width: 200, fontName: "F1-Bold" },
              { str: "Additional explanation under the subheading using regular body typography and normal line spacing.", transform: [11, 0, 0, 11, 50, 595], width: 440, fontName: "F1" },
            ]
          : []),
        // Footer page number
        { str: `Page ${pageNum}`, transform: [9, 0, 0, 9, 280, 30], width: 40, fontName: "F1" },
      ];
      return buildPageVisualLines(pageNum, items, undefined, 612);
    };

    const layouts = [
      makePage(1, "1. Consensus Algorithms", "1.1 Raft Basics"),
      makePage(2, "2. Replication Strategies"),
      makePage(3, "3. Fault Tolerance", "3.1 Leader Election"),
      makePage(4, "4. Storage Engines"),
    ];

    expect(computeBodyFontSize(layouts)).toBe(11);
    const toc = detectPdfStructureToc(
      layouts,
      layouts.map((l) => l.plainLines.join("\n"))
    );

    expect(toc.some((i) => i.title.includes("Distributed Systems Handbook"))).toBe(false);
    expect(toc.map((i) => i.title)).toEqual([
      "1. Consensus Algorithms",
      "1.1 Raft Basics",
      "2. Replication Strategies",
      "3. Fault Tolerance",
      "3.1 Leader Election",
      "4. Storage Engines",
    ]);
    expect(toc.find((i) => i.title === "1.1 Raft Basics")?.level).toBe(2);
    expect(toc[0].source).toBe("structure");
  });
});
