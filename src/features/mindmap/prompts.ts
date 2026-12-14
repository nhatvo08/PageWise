import type { SummaryFormat } from "@/contracts";

export function buildSummaryMindmapPrompt(opts: {
  docTitle: string;
  locale: "vi" | "en";
  format: SummaryFormat;
  profilePrompt: string;
  tocBlock: string;
  contextText: string;
}): string {
  const { docTitle, locale, format, profilePrompt, tocBlock, contextText } =
    opts;
  const lang = locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  const formatInstructions: Record<SummaryFormat, string> = {
    overview:
      "Produce a crisp executive study overview with: Core Thesis / Big Picture, Key Pillars & Arguments, Important Definitions/Formulas (LaTeX $...$ supported), and Key Takeaways.",
    study_guide:
      "Produce a structured section-by-section Study Guide: Learning Objectives, Core Concepts per part, How concepts connect/contrast, Common Misconceptions, and 3 Self-Check Reflection Questions at the end.",
    glossary:
      "Produce a comprehensive Key Concepts & Glossary Markdown table + grouped explanations covering every crucial term, symbol, or framework mentioned in the excerpts, with a short intuitive example for each.",
    cheatsheet:
      "Produce an ultra-dense, high-yield Cheat Sheet for rapid revision: Rules of Thumb, Formulas/Patterns, Comparison Tables (When to use X vs Y), Step-by-Step Procedures, and Pitfalls to Avoid.",
  };

  return `Analyze the excerpts from "${docTitle}" and produce:
1. "summaryMarkdown" in ${lang}: ${formatInstructions[format]}
   - MANDATORY CITATIONS: Attach exact clickable citation tags [[unit:NUMBER|LABEL]] (e.g., [[unit:5|Trang 5]]) next to major points using ONLY unitIndex and unitLabel present in EXCERPTS.
   - Use clean Markdown headings, bullet lists, tables, and LaTeX math ($...$) where appropriate.
2. "mermaidCode": A clean, valid Mermaid "flowchart LR" concept map of the core ideas and relationships.
   - STRICT Mermaid rules: Wrap EVERY node label in double quotes like Root["Main Topic"] --> A["Branch 1"].
   - NEVER use double quotes, square brackets, curly braces, or HTML inside labels.
   - Keep node IDs short alphanumeric (Root, A1, B2) and labels concise (2–6 words), 8 to 15 nodes.

${profilePrompt}${tocBlock}

Return ONLY valid raw JSON (no markdown code fences around the JSON):
{
  "summaryMarkdown": "### ...",
  "mermaidCode": "flowchart LR\\n  Root[\\"Topic\\"] --> A[\\"Branch 1\\"]"
}

EXCERPTS:
${contextText}`;
}
