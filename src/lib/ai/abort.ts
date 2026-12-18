/**
 * Combines an optional request abort signal with a hard timeout so a client
 * disconnect cancels provider work while a hung upstream still times out.
 */
export function combineAbortSignals(
  userSignal: AbortSignal | undefined,
  timeoutMs: number
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!userSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([userSignal, timeoutSignal]);
  }
  return userSignal;
}
