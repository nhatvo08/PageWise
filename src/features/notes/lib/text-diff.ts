export interface DiffLine {
  kind: "unchanged" | "removed" | "added";
  text: string;
}

export interface DiffSummary {
  added: number;
  removed: number;
  unchanged: number;
}

const MAX_LCS_LINES = 500;

/**
 * Compute a clean line-by-line Before/After diff using Longest Common Subsequence (LCS).
 * Falls back to a compact prefix/suffix diff for very large documents (> 500 lines)
 * to keep UI rendering instantaneous.
 */
export function computeLineDiff(original: string, suggested: string): DiffLine[] {
  const a = original ? original.replace(/\r\n/g, "\n").split("\n") : [];
  const b = suggested ? suggested.replace(/\r\n/g, "\n").split("\n") : [];

  if (a.length === 0 && b.length === 0) return [];
  if (a.length === 0) return b.map((text) => ({ kind: "added", text }));
  if (b.length === 0) return a.map((text) => ({ kind: "removed", text }));

  // Trim common prefix & suffix first for speed and smaller DP table
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const out: DiffLine[] = [];
  for (let i = 0; i < prefix; i++) {
    out.push({ kind: "unchanged", text: a[i] });
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  if (midA.length === 0 && midB.length === 0) {
    // identical
  } else if (midA.length > MAX_LCS_LINES || midB.length > MAX_LCS_LINES) {
    for (const line of midA) out.push({ kind: "removed", text: line });
    for (const line of midB) out.push({ kind: "added", text: line });
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp: Int32Array[] = Array.from(
      { length: m + 1 },
      () => new Int32Array(n + 1)
    );
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        out.push({ kind: "unchanged", text: midA[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        out.push({ kind: "removed", text: midA[i] });
        i++;
      } else {
        out.push({ kind: "added", text: midB[j] });
        j++;
      }
    }
    while (i < m) {
      out.push({ kind: "removed", text: midA[i++] });
    }
    while (j < n) {
      out.push({ kind: "added", text: midB[j++] });
    }
  }

  for (let i = a.length - suffix; i < a.length; i++) {
    out.push({ kind: "unchanged", text: a[i] });
  }

  return out;
}

export function summarizeLineDiff(lines: DiffLine[]): DiffSummary {
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const l of lines) {
    if (l.kind === "added") added++;
    else if (l.kind === "removed") removed++;
    else unchanged++;
  }
  return { added, removed, unchanged };
}
