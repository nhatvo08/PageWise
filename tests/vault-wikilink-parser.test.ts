import { describe, it, expect } from "vitest";
import {
  extractHeadings,
  extractInlineTags,
  extractSectionByHeading,
  extractWikiLinks,
  renameWikilinksInContent,
  slugifyHeading,
} from "@/features/notes/server";

describe("Obsidian wikilink & markdown parser", () => {
  it("extracts wikilinks, aliases, headings, embeds, doc_ref, and unit_ref while ignoring code blocks", () => {
    const md = [
      "See [[Deep Learning]] and [[Neural Nets|NNs]] plus [[Transformers#Attention|Self-Attention]].",
      "Embed: ![[Summary Note#Key Points]]",
      "PageWise links: [[doc:doc_123|Attention Paper]] and [[unit:4|Page 4]].",
      "```md",
      "Ignored [[Code Link]] and ![[Code Embed]]",
      "```",
      "Inline code `[[Inline Ignored]]` should also be skipped.",
    ].join("\n");

    const links = extractWikiLinks(md);
    expect(links.length).toBe(6);

    expect(links[0]).toMatchObject({
      linkType: "wikilink",
      targetTitle: "Deep Learning",
      targetHeading: "",
      alias: "",
    });
    expect(links[1]).toMatchObject({
      linkType: "wikilink",
      targetTitle: "Neural Nets",
      alias: "NNs",
    });
    expect(links[2]).toMatchObject({
      linkType: "wikilink",
      targetTitle: "Transformers",
      targetHeading: "Attention",
      alias: "Self-Attention",
    });
    expect(links[3]).toMatchObject({
      linkType: "embed",
      targetTitle: "Summary Note",
      targetHeading: "Key Points",
    });
    expect(links[4]).toMatchObject({
      linkType: "doc_ref",
      targetDocId: "doc_123",
      alias: "Attention Paper",
    });
    expect(links[5]).toMatchObject({
      linkType: "unit_ref",
      unitIndex: 4,
      alias: "Page 4",
    });
  });

  it("extracts Unicode and nested inline tags while ignoring headings, URLs, hex colors, and code", () => {
    const md = [
      "# Heading is not a tag",
      "Studying #học-tập/toán and #ai/llm_2026 today.",
      "Color #ff00aa and #123 should be ignored, as well as https://example.com/#frag",
      "```",
      "#inside-code-fence",
      "```",
    ].join("\n");

    const tags = extractInlineTags(md);
    expect(tags).toEqual(["học-tập/toán", "ai/llm_2026"]);
  });

  it("extracts headings and slices a specific heading section for ![[Note#Heading]] embeds", () => {
    const md = [
      "# Tổng quan",
      "Intro text",
      "## Kiến trúc hệ thống",
      "Detail A",
      "### Con 1",
      "Sub detail",
      "## Kết luận",
      "Final line",
    ].join("\n");

    const headings = extractHeadings(md);
    expect(headings.map((h) => [h.level, h.slug])).toEqual([
      [1, "tong-quan"],
      [2, "kien-truc-he-thong"],
      [3, "con-1"],
      [2, "ket-luan"],
    ]);
    expect(slugifyHeading("Định lý Bayes")).toBe("dinh-ly-bayes");

    const section = extractSectionByHeading(md, "Kiến trúc hệ thống");
    expect(section).toContain("Detail A");
    expect(section).toContain("### Con 1");
    expect(section).not.toContain("Final line");
  });

  it("renames wikilinks and embeds while preserving aliases, headings, and code blocks", () => {
    const md = [
      "Ref [[Old Concept]] and [[Old Concept|Alias]] and ![[Old Concept#Intro]].",
      "Keep `[[Old Concept]]` inside inline code untouched.",
    ].join("\n");

    const { content, changed } = renameWikilinksInContent(
      md,
      "Old Concept",
      "New Concept"
    );
    expect(changed).toBe(true);
    expect(content).toContain("[[New Concept]]");
    expect(content).toContain("[[New Concept|Alias]]");
    expect(content).toContain("![[New Concept#Intro]]");
    expect(content).toContain("`[[Old Concept]]`");
  });
});
