"use client";

import { translations } from "@/lib/i18n/translations";
import React, { useMemo, useState } from "react";
import type { VersionedStudioArtifact } from "../schemas";

interface DiffRow {
  type: "same" | "add" | "del";
  text: string;
}

function computeSimpleLineDiff(before: string, after: string): DiffRow[] {
  const a = before.split("\n");
  const b = after.split("\n");

  // Guard against huge files for O(N*M) LCS
  if (a.length * b.length > 250_000) {
    const out: DiffRow[] = [];
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        out.push({ type: "same", text: a[i] ?? "" });
      } else {
        if (i < a.length) out.push({ type: "del", text: a[i] });
        if (i < b.length) out.push({ type: "add", text: b[i] });
      }
    }
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint32Array[] = Array.from(
    { length: m + 1 },
    () => new Uint32Array(n + 1)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rows.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: "del", text: a[i] });
      i++;
    } else {
      rows.push({ type: "add", text: b[j] });
      j++;
    }
  }
  while (i < m) rows.push({ type: "del", text: a[i++] });
  while (j < n) rows.push({ type: "add", text: b[j++] });
  return rows;
}

interface ArtifactDiffViewProps {
  onRestore?: (code: string) => void;
  versions: VersionedStudioArtifact[];
  active: VersionedStudioArtifact;
  draftCode: string;
  isDirty: boolean;
  locale: "vi" | "en";
}

export const ArtifactDiffView = React.memo(function ArtifactDiffView({
  versions,
  onRestore,
  active,
  draftCode,
  isDirty,
  locale,
}: ArtifactDiffViewProps) {
  const isVi = locale === "vi";
  const defaultBaseId =
    versions.length >= 2
      ? versions[Math.max(0, versions.findIndex((v) => v.id === active.id) - 1)]
          ?.id ?? versions[0].id
      : active.id;

  const [baseId, setBaseId] = useState<string>(defaultBaseId);

  const baseArtifact =
    versions.find((v) => v.id === baseId) ?? versions[0] ?? active;

  const compareBefore = isDirty ? active.code : baseArtifact.code;
  const compareAfter = isDirty ? draftCode : active.code;

  const rows = useMemo(
    () => computeSimpleLineDiff(compareBefore, compareAfter),
    [compareBefore, compareAfter]
  );

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const r of rows) {
      if (r.type === "add") added++;
      else if (r.type === "del") removed++;
    }
    return { added, removed };
  }, [rows]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          {isDirty ? (
            <span style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? `So sánh v${active.version} với bản đang sửa (chưa lưu)`
                : `Comparing v${active.version} with unsaved draft`}
            </span>
          ) : versions.length > 1 ? (
            <>
              <span style={{ color: "var(--text-muted)" }}>
                {isVi ? "So sánh từ:" : "Compare from:"}
              </span>
              <select
                value={baseArtifact.id}
                onChange={(e) => setBaseId(e.target.value)}
                className="rounded border px-1.5 py-0.5 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} ({v.source === "user" ? "User" : "AI"})
                  </option>
                ))}
              </select>
              <span style={{ color: "var(--text-muted)" }}>→</span>
              <span className="font-semibold">
                v{active.version} ({active.source === "user" ? "User" : "AI"})
              </span>
            </>
          ) : (
            <span style={{ color: "var(--text-muted)" }}>
              {isVi
                ? "Chưa có phiên bản khác để so sánh. Hãy chỉnh sửa để xem diff."
                : "No other version to compare yet. Edit the artifact to see live diff."}
            </span>
          )}
        </div>

        {onRestore && !active.isStreaming && !isDirty && baseArtifact.code !== active.code && (
          <button type="button" className="cursor-pointer rounded-md bg-[var(--accent-soft)] px-2 py-1 font-medium text-[var(--accent)]"
            onClick={() => onRestore(baseArtifact.code)}>{translations[locale].studioRestore} v{baseArtifact.version}</button>
        )}
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="text-emerald-600 dark:text-emerald-400">
            +{stats.added}
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            -{stats.removed}
          </span>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto font-mono text-[11.5px] leading-relaxed"
        style={{ backgroundColor: "var(--bg-primary)" }}
      >
        {rows.map((row, idx) => {
          const bg =
            row.type === "add"
              ? "rgba(16, 185, 129, 0.14)"
              : row.type === "del"
                ? "rgba(244, 63, 94, 0.14)"
                : "transparent";
          const prefix =
            row.type === "add" ? "+" : row.type === "del" ? "-" : " ";
          const color =
            row.type === "add"
              ? "rgb(5, 150, 105)"
              : row.type === "del"
                ? "rgb(225, 29, 72)"
                : "var(--text-primary)";

          return (
            <div
              key={idx}
              className="flex px-3 py-0.5 whitespace-pre-wrap break-all"
              style={{ backgroundColor: bg }}
            >
              <span
                className="w-4 shrink-0 select-none font-semibold"
                style={{ color }}
              >
                {prefix}
              </span>
              <span style={{ color: row.type === "same" ? "var(--text-primary)" : color }}>
                {row.text || " "}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});
