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
        : 'Mix "mcq" (with 4 distinct "options" and verbatim "correctAnswer") and "open" (short conceptual answer) questions.';

  const bloomInstruction: Record<BloomLevel, string> = {
    understand:
      "Cognitive level: Remember & Understand — test accurate recall of core definitions, principles, and main arguments.",
    apply:
      "Cognitive level: Apply & Analyze — test cause-and-effect, comparisons, trade-offs, spotting subtle errors, and applying concepts to slightly new examples.",
    case_study:
      "Cognitive level: Real-world Case Study & Synthesis — frame questions around realistic mini-scenarios, edge cases, or diagnostic problems where the learner must choose/justify the right approach based on the text.",
  };

  const lang = locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const mistakesSection = mistakesBrief
    ? `\nLEARNER'S PREVIOUS WEAK SPOTS (design FRESH questions that re-test these exact concepts from new angles so the learner truly closes these gaps — do NOT just copy old wording verbatim):\n${mistakesBrief}\n`
    : "";

  return `Generate a high-quality ${count}-question study quiz in ${lang} grounded strictly in the provided excerpts from "${docTitle}".
${typeInstruction}
${bloomInstruction[bloomLevel]}
${profilePrompt}
${mistakesSection}
Rules:
- Markdown and LaTeX math ($...$) are supported in questions, options, hints, and explanations.
- For every question, provide a helpful short "hint" that nudges the learner without giving away the answer.
- Distractors in MCQ must be plausible and test real understanding (no silly/obvious throwaway options).
- Set accurate "unitIndex" and "unitLabel" from the excerpts.

Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "title": "Short quiz title",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "hint": "A brief clue pointing to the relevant principle",
      "explanation": "Clear explanation referencing the excerpt",
      "unitIndex": 1,
      "unitLabel": "Trang 1"
    }
  ]
}

SOURCE EXCERPTS:
${contextText}`;
}

export function buildGradeOpenQuestionsPrompt(opts: {
  locale: "vi" | "en";
  profilePrompt: string;
  gradingItems: unknown;
}): string {
  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  return `Grade these short-answer quiz responses fairly and constructively in ${lang}.
${opts.profilePrompt}
Scoring rules:
- 1.0 (isCorrect: true): Captures the core idea accurately even if phrased differently.
- 0.5 (isCorrect: false): Partially right, missing a key mechanism/condition.
- 0.0 (isCorrect: false): Incorrect or blank.
In "feedback", explicitly state what was right and what specific detail was missed or imprecise.
Return ONLY a JSON array: [{"id":"q1","score":1,"isCorrect":true,"feedback":"..."}]

ITEMS:
${JSON.stringify(opts.gradingItems)}`;
}
