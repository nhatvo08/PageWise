export function buildGenerateFlashcardsPrompt(opts: {
  count: number;
  locale: "vi" | "en";
  cardStyle: "qa" | "cloze" | "mixed";
  profilePrompt: string;
  existingFronts: string[];
  contextText: string;
}): string {
  const {
    count,
    locale,
    cardStyle,
    profilePrompt,
    existingFronts,
    contextText,
  } = opts;

  const styleInstruction =
    cardStyle === "cloze"
      ? 'ALL cards must have "cardType": "cloze" using Anki Cloze syntax {{c1::key term}} (or {{c1::key term::optional hint}}) in "front", and a concise explanation/context in "back".'
      : cardStyle === "qa"
        ? 'ALL cards must have "cardType": "qa" with a sharp conceptual question in "front" and a concise accurate answer in "back".'
        : 'Mix "qa" (conceptual question/answer) and "cloze" (using {{c1::key term}} in "front" and brief explanation in "back").';

  const lang = locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  const existingAvoidBlock =
    existingFronts.length > 0
      ? `\nEXISTING CARDS TO AVOID DUPLICATING:\n${existingFronts
          .slice(0, 15)
          .map((f) => `- ${f.slice(0, 120)}`)
          .join("\n")}\n`
      : "";

  return `Create ${count} atomic, high-yield Active Recall flashcards in ${lang} from the study content below.
${styleInstruction}
${profilePrompt}
${existingAvoidBlock}
Rules:
- One atomic concept per card. Markdown and $LaTeX$ are supported.
- Avoid trivial copy-paste or duplicate questions.
- Return ONLY a valid JSON array:
[{"front":"...","back":"...","cardType":"qa","unitIndex":1,"unitLabel":"Trang 1"}]

CONTENT:
${contextText}`;
}
