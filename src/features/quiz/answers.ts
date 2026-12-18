export function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function stripOptionLetterPrefix(s: string): string {
  return s.trim().replace(/^(?:option\s+)?[a-z][.):\-]\s+/i, "").trim();
}

export function optionLetterIndex(value: string): number | null {
  const match = value
    .trim()
    .match(/^(?:option\s+)?([a-z])(?:[.):\-]|\s|$)/i);
  if (!match) return null;
  return match[1].toLowerCase().charCodeAt(0) - 97;
}

export function isBareOptionLetter(value: string): boolean {
  return /^(?:option\s+)?[a-z]$/i.test(value.trim());
}
