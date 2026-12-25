export interface OfficeQaEvalCase {
  id: string;
  language: "xlsx" | "pptx" | "docx";
  content: string;
  expectOk: boolean;
  expectedErrorCode?: string;
}

export const OFFICE_QA_GOLDEN_CASES: OfficeQaEvalCase[] = [
  {
    id: "xlsx-valid-budget",
    language: "xlsx",
    expectOk: true,
    content: JSON.stringify({
      title: "Study Hours Budget",
      sheets: [
        {
          name: "Weekly",
          rows: [
            ["Subject", "Planned", "Actual", "Variance"],
            ["Physics", 6, 7, "=C2-B2"],
            ["Biology", 5, 5, "=C3-B3"],
            ["Total", "=SUM(B2:B3)", "=SUM(C2:C3)", "=SUM(D2:D3)"],
          ],
        },
      ],
    }),
  },
  {
    id: "xlsx-detect-div-zero",
    language: "xlsx",
    expectOk: false,
    expectedErrorCode: "formula_error",
    content: JSON.stringify({
      title: "Broken Formula",
      sheets: [
        {
          name: "Errors",
          rows: [
            ["Numerator", "Denominator", "Ratio"],
            [10, 0, "=A2/B2"],
          ],
        },
      ],
    }),
  },
  {
    id: "pptx-valid-deck",
    language: "pptx",
    expectOk: true,
    content: JSON.stringify({
      title: "Spaced Repetition Overview",
      theme: { background: "#ffffff", text: "#0f172a", accent: "#2563eb" },
      slides: [
        {
          title: "Why Spaced Repetition Works",
          bullets: [
            "Combats the forgetting curve with adaptive intervals",
            "Schedules reviews right before recall probability drops",
          ],
        },
        {
          title: "FSRS Core Variables",
          bullets: [
            "Stability: days until retrievability reaches 90%",
            "Difficulty: inherent complexity of the concept",
          ],
        },
      ],
    }),
  },
  {
    id: "docx-valid-study-note",
    language: "docx",
    expectOk: true,
    content:
      "<h1>Cellular Respiration</h1><h2>Key Stages</h2><p>Glycolysis occurs in the cytoplasm and produces pyruvate.</p><table><tr><th>Stage</th><th>Location</th></tr><tr><td>Glycolysis</td><td>Cytoplasm</td></tr><tr><td>Krebs Cycle</td><td>Mitochondria</td></tr></table>",
  },
  {
    id: "docx-detect-empty",
    language: "docx",
    expectOk: false,
    expectedErrorCode: "empty_document",
    content: "<div>   </div>",
  },
];

export interface JsonRepairEvalCase {
  id: string;
  raw: string;
  expectedType: "object" | "array";
  validate: (parsed: unknown) => boolean;
}

export const JSON_REPAIR_GOLDEN_CASES: JsonRepairEvalCase[] = [
  {
    id: "reasoning-tag-and-fence",
    expectedType: "object",
    raw: `<think>Let me compute the JSON answer carefully.</think>\n\`\`\`json\n{"title": "Physics Quiz", "count": 3,}\n\`\`\``,
    validate: (v) =>
      typeof v === "object" &&
      v !== null &&
      (v as Record<string, unknown>).title === "Physics Quiz" &&
      (v as Record<string, unknown>).count === 3,
  },
  {
    id: "latex-backslashes-preserved",
    expectedType: "object",
    raw: `Here is the result:\n{"formula": "$\\frac{1}{2}mv^2 + \\theta$", "note": "Valid"}`,
    validate: (v) => {
      const f = (v as Record<string, unknown>)?.formula;
      return typeof f === "string" && f.includes("\\frac") && f.includes("\\theta");
    },
  },
  {
    id: "unclosed-think-preamble",
    expectedType: "array",
    raw: `<think>step 1</think>Sure! [{"q": "What is ATP?", "a": "Energy currency",}]`,
    validate: (v) => Array.isArray(v) && v.length === 1,
  },
  {
    id: "nested-braces-in-string",
    expectedType: "object",
    raw: `Output: {"code": "function f() { return { a: 1 }; }", "ok": true}`,
    validate: (v) =>
      typeof v === "object" &&
      v !== null &&
      (v as Record<string, unknown>).ok === true,
  },
];

export interface MermaidEvalCase {
  id: string;
  raw: string;
  fallbackTitle: string;
  mustContain: string[];
  mustNotContain: string[];
}

export const MERMAID_SANITIZE_GOLDEN_CASES: MermaidEvalCase[] = [
  {
    id: "fenced-with-parens-and-reserved-end",
    raw: `<think>drawing graph</think>\n\`\`\`mermaid\nflowchart TD\n  A[Start (Step 1)] --> end[Finish (Done)]\n\`\`\``,
    fallbackTitle: "Workflow",
    mustContain: ["flowchart TD", 'A["Start (Step 1)"]', 'EndNode["Finish (Done)"]'],
    mustNotContain: ["```", "<think>"],
  },
  {
    id: "invalid-header-falls-back-cleanly",
    raw: "Just plain text with no diagram",
    fallbackTitle: "Study Map",
    mustContain: ["flowchart LR", 'Root["Study Map"]'],
    mustNotContain: ["Just plain text"],
  },
];
