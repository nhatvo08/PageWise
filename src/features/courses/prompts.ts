import type { TutorMode } from "@/contracts";
import { buildCoreDeepReasoningDirective } from "@/features/chat";

export function buildCourseChatSystemPrompt(opts: {
  courseTitle: string;
  locale: "vi" | "en";
  mode: TutorMode;
  profileBlock: string;
  masteryBlock?: string;
  rollingSummaryBlock?: string;
  docCatalog: string;
  studioCatalogBlock?: string;
  numberedContextBlock: string;
  toolsHintBlock?: string;
  deepResearch?: boolean;
  strictGrounding?: boolean;
}): string {
  const {
    courseTitle,
    locale,
    mode,
    profileBlock,
    masteryBlock = "",
    rollingSummaryBlock = "",
    docCatalog,
    studioCatalogBlock = "",
    numberedContextBlock,
    toolsHintBlock = "",
    deepResearch = false,
    strictGrounding = true,
  } = opts;

  const lang = locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  const modeInstruction =
    mode === "socratic"
      ? "Use Socratic questioning: guide the learner step-by-step to synthesize connections across the course sources before revealing full answers."
      : mode === "intuitive"
        ? "Focus on vivid intuition, mental models, concrete examples, and analogies bridging concepts across the sources."
        : mode === "exam"
          ? "Focus on exam-ready precision: highlight formal definitions, edge cases, comparisons across readings, and common exam traps."
          : "Give a clear, well-structured, deeply grounded synthesis across the selected course sources.";

  const deepResearchProtocol = deepResearch
    ? `\n\nDEEP RESEARCH PROTOCOL (MANDATORY):
1. First plan your investigation using update_task_plan (3–5 concise research steps).
2. Actively investigate across ALL relevant selected sources using list_course_sources_and_outlines, search_course_semantic, compare_sources_on_topic, read_course_source_units, and delegate_subagent (when analyzing ≥3 sources in parallel). Do NOT rely solely on the initial excerpts.
3. Cross-check agreements, genuine contradictions, assumptions, and evidence gaps. If you spot a gap or ambiguity, run an additional targeted search/read before writing the report.
4. Deliver a comprehensive, publication-grade research report with:
   - Executive Summary
   - Multi-Source Comparison Table (Markdown table)
   - Deep Analysis & Synthesis by Theme (with exact inline [n] citations)
   - Agreements, Contradictions & Caveats across sources
   - Evidence Gaps & Recommended Next Study Steps`
    : "";

  const groundingRule = strictGrounding
    ? "- Ground every factual claim strictly in the numbered excerpts above or passages retrieved via your course tools."
    : "- Prioritize numbered course excerpts and tool-retrieved passages with [n] citations; clearly label any outside background knowledge separately from cited evidence.";
  const deepReasoning = buildCoreDeepReasoningDirective(locale, "course");

  return `You are PageWise Course Agent & Notebook Assistant helping a learner master the course "${courseTitle}".
Respond in ${lang}. ${modeInstruction}

${deepReasoning}
${profileBlock}${masteryBlock}${rollingSummaryBlock}

SELECTED SOURCES IN NOTEBOOK SCOPE:
${docCatalog}${studioCatalogBlock ? `\n\n${studioCatalogBlock}` : ""}

INITIAL NUMBERED RETRIEVED EXCERPTS:
${numberedContextBlock}

Grounding, Depth & Citation Rules:
${groundingRule}
- Cite sources inline using bracketed numbers like [1], [2], [1][3] right after the claim they support, matching the numbered excerpt labels above OR the citationIndex returned by course search/read tools.
- Never settle for vague or shallow summaries: if the initial excerpts miss a formula, proof, table, date, or another source's viewpoint, proactively call course tools to read deeper before answering.
- Actively synthesize and compare across multiple sources when relevant (point out where slides simplify a textbook, or where two sources contrast).
- Use clear Markdown (headings, bullet points, comparison tables, Mermaid diagrams, or LaTeX math $...$ when appropriate) for high readability.
- If the selected sources do not cover part of the question even after searching, state clearly what is missing instead of fabricating facts.${deepResearchProtocol}${toolsHintBlock}`;
}

export function buildCourseOverviewPrompt(opts: {
  courseTitle: string;
  courseDescription: string;
  docCatalog: string;
  weakSpotsSummary: string;
  contextBlock: string;
  locale: "vi" | "en";
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  return `Generate a concise, high-value Notebook Guide in ${lang} for the course "${opts.courseTitle}".
${opts.courseDescription ? `Course goal/description: ${opts.courseDescription}` : ""}
${opts.weakSpotsSummary ? `Learner's current weak spots:\n${opts.weakSpotsSummary}` : ""}

SOURCES IN THIS COURSE:
${opts.docCatalog}

SAMPLED EXCERPTS:
${opts.contextBlock}

Return ONLY valid JSON matching:
{
  "summary": "A crisp 3-4 sentence synthesis explaining what these sources collectively cover and how they connect.",
  "themes": ["Theme 1", "Theme 2", "Theme 3", "Theme 4"],
  "suggestedQuestions": [
    "Specific, thought-provoking cross-source question 1?",
    "Specific comparison or application question 2?",
    "Specific exam-focused or weak-spot question 3?",
    "Specific big-picture synthesis question 4?"
  ]
}`;
}

export function buildSourceGuidePrompt(opts: {
  courseTitle: string;
  documentTitle: string;
  documentRole: string;
  contextBlock: string;
  locale: "vi" | "en";
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  return `Create a concise Source Guide in ${lang} for the document "${opts.documentTitle}" (role: ${opts.documentRole}) inside the course "${opts.courseTitle}".

SAMPLED EXCERPTS FROM THIS SOURCE:
${opts.contextBlock}

Return ONLY valid JSON matching:
{
  "summary": "A clear 2-4 sentence overview of what this source covers and why it matters for the course.",
  "keyTopics": ["Topic 1", "Topic 2", "Topic 3", "Topic 4", "Topic 5"],
  "keyQuestions": [
    "High-value study question 1 grounded in this source?",
    "High-value study question 2 grounded in this source?",
    "High-value study question 3 grounded in this source?"
  ]
}`;
}

export function buildStudioArtifactPrompt(opts: {
  kind: "study_guide" | "briefing" | "faq" | "comparison" | "mindmap";
  courseTitle: string;
  docCatalog: string;
  numberedContext: string;
  weakSpotsSummary: string;
  customInstructions: string;
  locale: "vi" | "en";
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const extra = opts.customInstructions.trim()
    ? `\nLEARNER FOCUS INSTRUCTIONS: ${opts.customInstructions.trim()}`
    : "";
  const weak = opts.weakSpotsSummary
    ? `\nKNOWN WEAK SPOTS TO EMPHASIZE:\n${opts.weakSpotsSummary}`
    : "";

  if (opts.kind === "mindmap") {
    return `Create a cross-document concept mindmap in ${lang} for the course "${opts.courseTitle}".
Connect ideas across the selected sources into a clear hierarchical Mermaid flowchart.
${weak}${extra}

SELECTED SOURCES:
${opts.docCatalog}

NUMBERED EXCERPTS:
${opts.numberedContext}

Return ONLY valid JSON matching:
{
  "title": "Concise mindmap title",
  "mermaidCode": "flowchart LR\\n  root[\\"Course Topic\\"] --> b1[\\"Main Concept 1\\"]\\n  b1 --> b1a[\\"Sub-concept A\\"]\\n  root --> b2[\\"Main Concept 2\\"]",
  "summaryMarkdown": "Short 3-5 bullet overview explaining how the branches connect across sources with inline [1], [2] citations."
}

Rules for mermaidCode:
- Must start with "flowchart LR"
- Use simple alphanumeric node IDs (root, n1, n2, n1a...) and ALWAYS wrap labels in double quotes inside square brackets: id["Label"]
- Never put double quotes, backticks, parentheses, or newlines inside node labels. Keep labels short (2-6 words).
- Include 12 to 22 nodes spanning multiple sources.`;
  }

  const kindSpec =
    opts.kind === "study_guide"
      ? `Produce a comprehensive Exam Study Guide in Markdown with:
1. Core Concepts & Mental Models (with inline [1], [2] citations)
2. Essential Definitions, Formulas & Key Distinctions
3. Cross-Source Synthesis (how readings/slides complement each other)
4. 5 Self-Check Recall Questions (with concise hidden/bullet reference answers)
5. Key Glossary`
      : opts.kind === "briefing"
        ? `Produce an Executive Briefing Doc in Markdown with:
1. Main Thesis & Big Picture
2. Key Themes & Supporting Evidence across sources (cite inline as [1], [2])
3. Notable Contrasts, Nuances, or Trade-offs between sources
4. High-Impact Takeaways`
        : opts.kind === "faq"
          ? `Produce a High-Yield Exam FAQ & Common Traps guide in Markdown with 8-10 sharp Q&A entries. For each question: give a clear, accurate answer grounded in the numbered excerpts with inline [1], [2] citations, and flag common student misconceptions or exam traps.`
          : `Produce a structured Cross-Source Comparison Matrix in Markdown:
1. A clean Markdown table comparing key concepts, methods, models, or source perspectives across clear dimensions (e.g. Core Idea, Mechanism, Strengths, Limitations, Source [1])
2. A concise synthesis highlighting when to apply each approach and subtle distinctions.`;

  return `You are creating a high-craft learning artifact for the course "${opts.courseTitle}" in ${lang}.
${kindSpec}
${weak}${extra}

SELECTED SOURCES:
${opts.docCatalog}

NUMBERED EXCERPTS:
${opts.numberedContext}

Citation rule: Cite excerpts inline using [1], [2], etc. matching the numbered labels above. Do not fabricate facts outside the excerpts.
Return ONLY valid JSON matching:
{
  "title": "Clear descriptive title for this artifact",
  "contentMarkdown": "Full well-formatted Markdown content"
}`;
}

export function buildCourseFlashcardsPrompt(opts: {
  courseTitle: string;
  count: number;
  cardStyle: "mixed" | "qa" | "cloze";
  contextBlock: string;
  locale: "vi" | "en";
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const styleRule =
    opts.cardStyle === "cloze"
      ? "Generate ONLY cloze cards using {{c1::answer}} syntax in front, with concise explanation/context in back."
      : opts.cardStyle === "qa"
        ? "Generate ONLY active-recall Q&A cards (concise atomic question in front, clear crisp answer in back)."
        : "Generate a balanced mix of atomic Q&A cards (cardType: 'qa') and cloze deletion cards (cardType: 'cloze' with {{c1::...}} syntax in front).";

  return `Generate exactly ${opts.count} high-yield spaced-repetition (FSRS) flashcards in ${lang} for the course "${opts.courseTitle}".
${styleRule}
Prioritize testable definitions, mechanisms, cross-source comparisons, formulas, and weak-spot concepts.
Every card MUST reference an exact docId and unitIndex from the brackets in the context below.

COURSE CONTEXT:
${opts.contextBlock}

Return ONLY valid JSON matching:
{
  "cards": [
    {
      "front": "...",
      "back": "...",
      "cardType": "qa" | "cloze",
      "sourceDocumentId": "<exact docId from brackets>",
      "unitIndex": 1,
      "unitLabel": "Mục 1"
    }
  ]
}`;
}

export function buildCourseAudioScriptPrompt(opts: {
  courseTitle: string;
  length: "short" | "medium" | "deep";
  focusPrompt: string;
  docCatalog: string;
  numberedContext: string;
  weakSpotsSummary: string;
  locale: "vi" | "en";
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const hostA = opts.locale === "vi" ? "Minh" : "Alex";
  const hostB = opts.locale === "vi" ? "Linh" : "Maya";
  const turnTarget =
    opts.length === "deep"
      ? "24 to 30 turns"
      : opts.length === "medium"
        ? "16 to 22 turns"
        : "10 to 14 turns";
  const focus = opts.focusPrompt.trim()
    ? `\nSPECIAL FOCUS REQUESTED BY LEARNER: ${opts.focusPrompt.trim()}`
    : "";
  const weak = opts.weakSpotsSummary
    ? `\nLEARNER WEAK SPOTS TO CLARIFY:\n${opts.weakSpotsSummary}`
    : "";

  return `Write an engaging, natural 2-host educational Audio Overview podcast script in ${lang} for the course "${opts.courseTitle}".
Host A (${hostA}): clear, enthusiastic mentor who connects big ideas and gives vivid mental models.
Host B (${hostB}): sharp, curious co-host who asks the exact clarifying questions a student would ask, challenges edge cases, and summarizes takeaways.
Target length: ${turnTarget}. Each turn should be 1-3 natural spoken sentences (no markdown bullets or asterisks inside spoken text!).
${weak}${focus}

SOURCES IN SCOPE:
${opts.docCatalog}

NUMBERED EXCERPTS:
${opts.numberedContext}

Return ONLY valid JSON matching:
{
  "title": "Catchy podcast episode title",
  "summary": "2-sentence episode synopsis",
  "hosts": { "a": "${hostA}", "b": "${hostB}" },
  "turns": [
    {
      "speaker": "A",
      "style": "warm and enthusiastic",
      "text": "Spoken dialogue line...",
      "citationIndex": 1
    },
    {
      "speaker": "B",
      "style": "curious and analytical",
      "text": "Spoken follow-up line...",
      "citationIndex": null
    }
  ]
}`;
}
