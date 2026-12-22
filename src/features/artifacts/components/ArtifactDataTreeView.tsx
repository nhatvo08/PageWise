"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Search } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { formatJsonSource } from "../json-format";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { RichMarkdown } from "@/components/shared/RichMarkdown";

interface TreeNodeProps {
  label: string;
  value: unknown;
  depth?: number;
  search: string;
}

function JsonTreeNode({ label, value, depth = 0, search }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(depth < 2);
  const isObject = value !== null && typeof value === "object";
  const isArray = Array.isArray(value);

  const open = expanded || Boolean(search);
  const matchesSearch =
    !search ||
    label.toLowerCase().includes(search) ||
    (!isObject && String(value).toLowerCase().includes(search));

  if (!isObject) {
    if (!matchesSearch) return null;
    const color =
      typeof value === "string"
        ? "rgb(5, 150, 105)"
        : typeof value === "number"
          ? "rgb(37, 99, 235)"
          : typeof value === "boolean"
            ? "rgb(147, 51, 234)"
            : "var(--text-muted)";

    return (
      <div
        className="flex items-baseline gap-1.5 py-0.5 font-mono text-[11.5px]"
        style={{ paddingLeft: `${depth * 14}px` }}
      >
        <span style={{ color: "var(--text-secondary)" }}>{label}:</span>
        <span className="break-all" style={{ color }}>
          {typeof value === "string" ? `"${value}"` : String(value)}
        </span>
      </div>
    );
  }

  if (search && !matchesSearch && !JSON.stringify(value).toLowerCase().includes(search)) return null;
  const entries = isArray
    ? value.map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-1 py-0.5 text-left font-mono text-[11.5px] cursor-pointer hover:opacity-85"
        style={{ paddingLeft: `${depth * 14}px` }}
      >
        {open ? (
          <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
        )}
        <span className="font-semibold" style={{ color: "var(--accent)" }}>
          {label}
        </span>
        <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </button>
      {open && (
        <div>
          {entries.map(([k, v]) => (
            <JsonTreeNode
              key={k}
              label={k}
              value={v}
              depth={depth + 1}
              search={search && matchesSearch ? "" : search}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface ArtifactDataTreeViewProps {
  onChangeCode?: (code: string) => void;
  kind: "json" | "yaml" | "xml";
  code: string;
  locale: "vi" | "en";
}

export const ArtifactDataTreeView = React.memo(function ArtifactDataTreeView({
  kind,
  onChangeCode,
  code,
  locale,
}: ArtifactDataTreeViewProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [search, setSearch] = useState("");

  const parsedJson = useMemo(() => {
    if (kind !== "json") return { ok: true as const, data: null, error: null };
    try {
      return { ok: true as const, data: JSON.parse(code), error: null };
    } catch (err) {
      return {
        ok: false as const,
        data: null,
        error: err instanceof Error ? err.message : "Invalid JSON",
      };
    }
  }, [code, kind]);

  if (kind === "json") {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="relative flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isVi ? "Tìm key hoặc giá trị..." : "Search keys or values..."}
              className="w-full rounded border pl-6 pr-2 py-0.5 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
          {parsedJson.ok && onChangeCode && <>
            <Tool title={t.studioFormat} onClick={() => onChangeCode(formatJsonSource(code))}>{t.studioFormat}</Tool>
            <Tool title={t.studioCompact} onClick={() => onChangeCode(formatJsonSource(code,true))}>{t.studioCompact}</Tool>
          </>}
          {parsedJson.ok ? (
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              {isVi ? "JSON hợp lệ" : "Valid JSON"}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-mono"
              style={{ color: "var(--danger)" }}
            >
              <AlertTriangle className="h-3 w-3" />
              <span>{parsedJson.error}</span>
            </span>
          )}
        </div>

        <div
          className="flex-1 overflow-auto p-3.5"
          style={{ backgroundColor: "var(--bg-primary)" }}
        >
          {parsedJson.ok ? (
            <JsonTreeNode
              label="$"
              value={parsedJson.data}
              search={search.trim().toLowerCase()}
            />
          ) : (
            <RichMarkdown content={`\`\`\`json\n${code}\n\`\`\``} />
          )}
        </div>
      </div>
    );
  }

  const lines = code.split(/\r?\n/);
  const hits = lines.map((line,i) => ({ line, i })).filter(({ line }) => line.toLowerCase().includes(search.toLowerCase()));
  return <div className="flex h-full flex-col">
    <ToolRow>
      <input type="search" className={fieldStyle + " flex-1"} value={search}
        placeholder={t.studioFilter} onChange={e => setSearch(e.target.value)}/>
      {hits.length} / {lines.length}
    </ToolRow>
    <div className="flex-1 overflow-auto p-3.5">
      {search ? hits.map(({ line,i }) => <pre className="text-xs" key={i}><span className="mr-4 text-[var(--accent)]">{i+1}</span>{line}</pre>) :
        <RichMarkdown content={"```" + kind + "\n" + code + "\n```"}/>}
    </div>
  </div>;
});
