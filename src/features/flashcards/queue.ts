import type { FlashcardItem } from "./types";

type QueueCard = Pick<FlashcardItem, "isDue" | "dueAt" | "isSuspended" | "isBuried" | "buriedUntil">;

export function reviewQueue<T extends QueueCard>(cards: readonly T[], now = Date.now()) {
  return cards.filter(c => c.isDue && c.dueAt <= now && !c.isSuspended && !c.isBuried)
    .sort((a, b) => a.dueAt - b.dueAt);
}

export function nextWakeTime(cards: readonly QueueCard[], now = Date.now()) {
  let wake = Infinity;
  for (const card of cards) {
    if (card.isSuspended) continue;
    const next = Math.max(card.dueAt, card.buriedUntil ?? 0);
    if (next > now) wake = Math.min(wake, next);
  }
  return Number.isFinite(wake) ? wake : null;
}
