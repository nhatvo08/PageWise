/**
 * Combines an optional request abort signal with a hard timeout so a client
 * disconnect cancels provider work while a hung upstream still times out.
 * When `timeoutMs <= 0` (unlimited), no timeout signal is attached.
 */
export function combineAbortSignals(
  userSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal | undefined {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return userSignal;
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!userSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([userSignal, timeoutSignal]);
  }
  return userSignal;
}
