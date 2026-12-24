"use client";

import React, { useMemo } from "react";

export interface DiffLine {
  kind: "context" | "added" | "removed";
  text: string;
}

export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  const maxLines = 220;

  // Guard LCS matrix size on very large blocks; fall back to clean removed+added view
  if (a.length * b.length > maxLines * maxLines) {
    return [
      ...a.map((text): DiffLine => ({ kind: "removed", text })),
      ...b.map((text): DiffLine => ({ kind: "added", text })),
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ kind: "context", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ kind: "removed", text: a[i] });
      i++;
    } else {
      lines.push({ kind: "added", text: b[j] });
      j++;
    }
  }
  while (i < m) lines.push({ kind: "removed", text: a[i++] });
  while (j < n) lines.push({ kind: "added", text: b[j++] });
  return lines;
}

interface MarkdownDiffViewProps {
  before: string;
  after: string;
  locale?: "vi" | "en";
}

export const MarkdownDiffView = React.memo(function MarkdownDiffView({
  before,
  after,
  locale = "vi",
}: MarkdownDiffViewProps) {
  const { lines, addedCount, removedCount } = useMemo(() => {
    const computed = computeLineDiff(before, after);
    let added = 0;
    let removed = 0;
    for (const l of computed) {
      if (l.kind === "added") added++;
      else if (l.kind === "removed") removed++;
    }
    return { lines: computed, addedCount: added, removedCount: removed };
  }, [before, after]);

  return (
    <div
      className="rounded-lg border overflow-hidden text-[11px] font-mono"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-secondary)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-2.5 py-1 text-[10px] font-sans"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span>{locale === "vi" ? "Thay đổi nội dung" : "Content diff"}</span>
        <span className="inline-flex items-center gap-2 font-mono font-semibold">
          <span className="text-emerald-600 dark:text-emerald-400">
            +{addedCount}
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            −{removedCount}
          </span>
        </span>
      </div>
      <div className="max-h-64 overflow-y-auto pw-chat-scroll-subtle py-1">
        {lines.map((line, idx) => (
          <div
            key={idx}
            className={`flex gap-2 px-2.5 py-0.5 whitespace-pre-wrap break-words ${
              line.kind === "added"
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : line.kind === "removed"
                  ? "bg-rose-500/12 text-rose-700 dark:text-rose-300 line-through decoration-rose-400/60"
                  : ""
            }`}
            style={
              line.kind === "context"
                ? { color: "var(--text-secondary)" }
                : undefined
            }
          >
            <span className="w-3 shrink-0 select-none opacity-75">
              {line.kind === "added"
                ? "+"
                : line.kind === "removed"
                  ? "−"
                  : " "}
            </span>
            <span className="min-w-0 flex-1">{line.text || " "}</span>
          </div>
        ))}
      </div>
    </div>
  );
});
