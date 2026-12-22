import type { BloomLevel } from "@/contracts";

export function buildGenerateQuizPrompt(opts: {
  count: number;
  locale: "vi" | "en";
  docTitle: string;
  quizType: "mcq" | "open" | "mixed";
  bloomLevel: BloomLevel;
  profilePrompt: string;
  mistakesBrief: string;
  contextText: string;
  videoRange?: string;
}): string {
  const {
    count,
    locale,
    docTitle,
    quizType,
    bloomLevel,
    profilePrompt,
    mistakesBrief,
    contextText,
  } = opts;

  const typeInstruction =
    quizType === "mcq"
      ? 'All questions must have "type": "mcq" with exactly 4 distinct strings in "options" and "correctAnswer" matching one option verbatim.'
      : quizType === "open"
        ? 'All questions must have "type": "open" with no options and a concise, clear reference answer in "correctAnswer".'
        : 'Include both "mcq" (4 distinct options, copy one verbatim as "correctAnswer") and "open" questions. Every question, including open questions, MUST have its own nonempty string "correctAnswer".';

  const bloomInstruction: Record<BloomLevel, string> = {
    understand:
      "Cognitive level: Remember & Understand — test accurate comprehension of core principles, relationships, and arguments (avoid rote verbatim wording).",
    apply:
      "Cognitive level: Apply & Analyze — test cause-and-effect, comparisons, trade-offs, spotting subtle flaws, and transferring concepts to new examples.",
    case_study:
      "Cognitive level: Real-world Case Study & Evaluate — frame realistic mini-scenarios, edge cases, or diagnostic problems where the learner must choose and justify the right approach based on the text.",
    adaptive_mix:
      "Cognitive level: Progressive Bloom Scaffold — distribute questions across levels: ~30% Remember/Understand (foundations), ~40% Apply/Analyze (comparisons & mechanisms), and ~30% Case Study/Edge Cases (transfer & synthesis). Tag each question's \"bloomLevel\" as \"understand\", \"apply\", or \"case_study\".",
  };

  const lang = locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const unitExample = opts.videoRange || (locale === "vi" ? "Trang 1" : "Page 1");
  const openExample = {
    id: "q2", type: "open", bloomLevel: "apply", question: "Short question",
    correctAnswer: "Concise reference answer", explanation: "Source evidence",
    hint: "Recall cue", unitIndex: 1, unitLabel: unitExample,
  };
  const mistakesSection = mistakesBrief
    ? `\nLEARNER'S PREVIOUS WEAK SPOTS (design FRESH questions that re-test these exact concepts from new angles so the learner truly closes these gaps — do NOT copy old wording verbatim):\n${mistakesBrief}\n`
    : "";

  return `Generate a high-quality ${count}-question study quiz in ${lang} grounded strictly in the provided excerpts from "${docTitle}".
${typeInstruction}
${bloomInstruction[bloomLevel]}
${profilePrompt}
${mistakesSection}
Strict Item-Writing Rules:
${opts.videoRange ? `- This is a video lesson at ${opts.videoRange}. Use natural learner-facing language (in Vietnamese say "đoạn video", never "excerpt"). Test different ideas. Cite a real cue time from this segment in each explanation, not in the question. Never invent advice or attribute inferred conclusions to the speaker. Keep reference answers limited to what the transcript supports.` : ""}
- Markdown and LaTeX math ($...$) are supported in questions, options, hints, and explanations.
- For every question, provide a helpful short "hint" that nudges recall without giving away the answer.
- MCQ Distractor Quality:
  * Exactly 4 distinct options of similar length and grammatical structure.
  * NEVER use "All of the above" / "None of the above".
  * Vary which option position is correct (do NOT put the correct answer first every time).
  * Craft each wrong option around a plausible misconception, and provide "optionExplanations" mapping each option text to a 1-sentence reason why it is right or wrong.
- Set accurate "unitIndex" and "unitLabel" from the excerpts.

${quizType !== "mcq" ? "For open items include correctAnswer and omit options and optionExplanations." : ""}
Return ONLY a valid JSON object (no markdown fences) with a title and exactly ${count} items. The example shows field names, not the required count:
${quizType === "open" ? JSON.stringify({ title: "Quiz title", questions: [openExample] }) : `
{
  "title": "Short quiz title",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "bloomLevel": "apply",
      "question": "Question text",
      "options": ["Plausible distractor 1", "Correct conceptual answer", "Plausible distractor 2", "Plausible distractor 3"],
      "correctAnswer": "Correct conceptual answer",
      "optionExplanations": {
        "Plausible distractor 1": "Why this misconception fails",
        "Correct conceptual answer": "Why this is grounded in the text",
        "Plausible distractor 2": "Why this reverses cause and effect",
        "Plausible distractor 3": "Why this violates boundary condition"
      },
      "hint": "A brief clue pointing to the relevant principle",
      "explanation": "Clear explanation referencing the excerpt",
      "unitIndex": 1,
      "unitLabel": "${unitExample}"
    }${quizType === "mixed" ? ",\n    " + JSON.stringify(openExample) : ""}
  ]
}`}

SOURCE EXCERPTS:
${contextText}`;
}

export function buildGradeOpenQuestionsPrompt(opts: {
  locale: "vi" | "en";
  profilePrompt: string;
  gradingItems: unknown;
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  return `Grade these short-answer quiz responses fairly, consistently, and constructively in ${lang} using the reference answer AND the provided source excerpt.
${opts.profilePrompt}
4-Tier Rubric:
- 1.0 (isCorrect: true): Accurately captures the core mechanism/principle and key conditions (valid alternative phrasings grounded in the source excerpt receive full credit).
- 0.7 (isCorrect: true): Mostly accurate core idea with minor imprecision or one secondary detail omitted.
- 0.35 (isCorrect: false): Partially right or vague; misses a crucial causal mechanism, constraint, or distinction.
- 0.0 (isCorrect: false): Incorrect, irrelevant, gibberish, or blank.

In "feedback", explicitly state: (1) what the learner nailed, and (2) what exact concept/condition was missing or inaccurate.
Return ONLY a valid JSON array matching EVERY item id: [{"id":"q1","score":1,"isCorrect":true,"feedback":"..."}]

ITEMS:
${JSON.stringify(opts.gradingItems)}`;
}
