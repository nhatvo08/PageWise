export async function forkSessionToStandaloneApi(payload: {
  sourceKind: "document" | "course";
  sourceSessionId: string;
  locale: "vi" | "en";
}): Promise<{ sessionId: string; title: string; copiedMessages: number }> {
  const res = await fetch("/api/chat/sessions/fork-standalone", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Failed to continue session in Standalone Chat");
  }
  return res.json();
}
