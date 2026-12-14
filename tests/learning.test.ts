import { describe, it, expect } from "vitest";
import {
  createInitialFsrsState,
  scheduleFlashcardReview,
  previewNextIntervals,
} from "@/lib/learning/fsrs";
import {
  exportHighlightsToMarkdown,
  exportStudyNotesToMarkdown,
  exportFlashcardsToAnkiTsv,
} from "@/lib/learning/exporter";
import {
  NOTE_TEMPLATES,
  mergeHighlightsToMarkdown,
} from "@/lib/learning/note-templates";
import { buildDocumentUnits, getUnitOption } from "@/lib/learning/units";

describe("FSRS scheduler & exporters", () => {
  it("schedules next review state with ts-fsrs", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    const init = createInitialFsrsState(now);
    expect(init.reps).toBe(0);

    const previews = previewNextIntervals(init, now);
    expect(previews.again).toBeTruthy();
    expect(previews.good).toBeTruthy();
    expect(previews.easy).toBeTruthy();

    const afterGood = scheduleFlashcardReview(init, "good", now);
    expect(afterGood.reps).toBe(1);
    expect(afterGood.dueAt).toBeGreaterThan(now.getTime());
    expect(afterGood.stability).toBeGreaterThan(0);
  });

  it("exports highlights to Markdown grouped by unit", () => {
    const md = exportHighlightsToMarkdown({
      title: "Clean Architecture",
      author: "Robert C. Martin",
      highlights: [
        {
          color: "yellow",
          selectedText: "The Dependency Rule states source code dependencies point inward.",
          note: "Core principle of onion/clean architecture.",
          unitIndex: 5,
          unitLabel: "Trang 5",
          createdAt: 1000,
        },
      ],
    });

    expect(md).toContain("# Clean Architecture");
    expect(md).toContain("## Trang 5");
    expect(md).toContain("Dependency Rule");
    expect(md).toContain("**Note:** Core principle");
  });

  it("exports flashcards to Anki-compatible TSV", () => {
    const tsv = exportFlashcardsToAnkiTsv({
      deckTag: "Clean Architecture",
      flashcards: [
        {
          front: "What is the Dependency Rule?",
          back: "Dependencies can only point inwards.",
          unitLabel: "Trang 5",
        },
      ],
    });

    expect(tsv).toContain("#separator:tab");
    expect(tsv).toContain("What is the Dependency Rule?\tDependencies can only point inwards.");
    expect(tsv).toContain("pagewise::clean_architecture");
  });

  it("exports standalone study notes and highlights with Obsidian YAML frontmatter", () => {
    const md = exportStudyNotesToMarkdown({
      title: "Designing Data-Intensive Applications",
      author: "Martin Kleppmann",
      notes: [
        {
          title: "Replication Tradeoffs",
          content:
            "Leader-based replication scales reads [[unit:5|Trang 5]] with async lag caveats.",
          category: "key_idea",
          tags: ["distributed", "replication"],
          unitIndex: 5,
          unitLabel: "Trang 5",
          isPinned: true,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
      highlights: [
        {
          color: "blue",
          selectedText: "Replication means keeping a copy of the same data on multiple machines.",
          note: "Core definition.",
          unitIndex: 5,
          unitLabel: "Trang 5",
          createdAt: 1500,
        },
      ],
      include: "all",
      includeFrontmatter: true,
    });

    expect(md).toContain("---\ntitle: \"Designing Data-Intensive Applications\"");
    expect(md).toContain("  - distributed");
    expect(md).toContain("## Study Notes");
    expect(md).toContain("### 📌 Replication Tradeoffs");
    expect(md).toContain("**[Trang 5]**");
    expect(md).toContain("## Highlights");
    expect(md).toContain("**Note:** Core definition.");
  });

  it("merges highlights into structured Markdown with unit links and provides note templates", () => {
    expect(NOTE_TEMPLATES.map((t) => t.id)).toEqual([
      "blank",
      "cornell",
      "feynman",
      "chapter_summary",
      "qa",
    ]);

    const merged = mergeHighlightsToMarkdown(
      [
        {
          color: "yellow",
          selectedText: "Second passage",
          note: "My thought",
          unitIndex: 3,
          unitLabel: "Trang 3",
          createdAt: 200,
        },
        {
          color: "green",
          selectedText: "First passage",
          note: "",
          unitIndex: 1,
          unitLabel: "Trang 1",
          createdAt: 100,
        },
      ],
      "vi"
    );

    expect(merged.indexOf("[[unit:1|Trang 1]]")).toBeLessThan(
      merged.indexOf("[[unit:3|Trang 3]]")
    );
    expect(merged).toContain("> First passage");
    expect(merged).toContain("> Second passage\n\nMy thought");
  });

  it("builds human-readable document units and carries PDF chapter headings across pages", () => {
    const pdfUnits = buildDocumentUnits(
      {
        fileType: "pdf",
        totalUnits: 5,
        sections: [],
        toc: [
          { id: "c1", title: "Chương 1: Tổng quan", unitIndex: 1, level: 1 },
          { id: "c2", title: "Chương 2: Kiến trúc", unitIndex: 4, level: 1 },
        ],
      },
      "vi"
    );

    expect(pdfUnits).toHaveLength(5);
    expect(pdfUnits[0].displayLabel).toBe("Trang 1 · Chương 1: Tổng quan");
    expect(pdfUnits[2].displayLabel).toBe("Trang 3 · Chương 1: Tổng quan");
    expect(pdfUnits[3].displayLabel).toBe("Trang 4 · Chương 2: Kiến trúc");

    const fallback = getUnitOption(pdfUnits, 99, "pdf", "vi");
    expect(fallback.displayLabel).toBe("Trang 99");
  });
});
