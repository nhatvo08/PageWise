import type { StudySessionPlanItem } from "./schemas";

/**
 * Interleaves session items so:
 * 1. The learner warms up with retrieval cards, alternates with diagnostic repairs,
 *    and finishes with high-yield transfer verification.
 * 2. Two consecutive items never repeat the exact same `conceptId` when another
 *    concept is available (maximizing interleaving / discrimination benefit).
 */
export function interleaveSessionPlan(
  items: StudySessionPlanItem[]
): StudySessionPlanItem[] {
  if (items.length <= 2) return [...items];

  const cards = items.filter((i) => i.kind === "flashcard");
  const repairs = items.filter(
    (i) => i.kind === "misconception_repair" || i.kind === "leech_repair"
  );
  const transfers = items.filter((i) => i.kind === "transfer_probe");

  // Build desired alternating rhythm: 2 flashcards -> 1 repair -> 2 flashcards -> 1 transfer ...
  const rhythm: StudySessionPlanItem[] = [];
  let ci = 0;
  let ri = 0;
  let ti = 0;

  while (ci < cards.length || ri < repairs.length || ti < transfers.length) {
    for (let k = 0; k < 2 && ci < cards.length; k += 1) {
      rhythm.push(cards[ci++]);
    }
    if (ri < repairs.length) {
      rhythm.push(repairs[ri++]);
    }
    if (ci < cards.length) {
      rhythm.push(cards[ci++]);
    }
    if (ti < transfers.length && (ci >= cards.length || rhythm.length >= 3)) {
      rhythm.push(transfers[ti++]);
    }
  }

  // Second pass: eliminate adjacent duplicate conceptIds greedily
  const result: StudySessionPlanItem[] = [];
  const pool = [...rhythm];
  while (pool.length > 0) {
    const prevConcept = result[result.length - 1]?.conceptId;
    const pickIdx = prevConcept
      ? pool.findIndex((item) => item.conceptId !== prevConcept)
      : 0;
    const idx = pickIdx >= 0 ? pickIdx : 0;
    result.push(pool.splice(idx, 1)[0]);
  }

  return result;
}
