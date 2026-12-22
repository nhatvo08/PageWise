"use client";

import React, { useEffect, useState } from "react";
import {
  Info, Lightbulb, AlertTriangle, Flame, Quote, HelpCircle, FlaskConical, CheckCircle2,
  FileText, StickyNote, ChevronDown, ChevronRight,
} from "lucide-react";
import { type CalloutMeta } from "./obsidian-markdown";

function CalloutIcon({ kind, color }: { kind: CalloutMeta["icon"]; color: string }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  const style = { color };
  switch (kind) {
    case "info":
      return <Info className={cls} style={style} />;
    case "tip":
      return <Lightbulb className={cls} style={style} />;
    case "warning":
      return <AlertTriangle className={cls} style={style} />;
    case "danger":
      return <Flame className={cls} style={style} />;
    case "quote":
      return <Quote className={cls} style={style} />;
    case "question":
      return <HelpCircle className={cls} style={style} />;
    case "example":
      return <FlaskConical className={cls} style={style} />;
    case "success":
      return <CheckCircle2 className={cls} style={style} />;
    case "abstract":
      return <FileText className={cls} style={style} />;
    default:
      return <StickyNote className={cls} style={style} />;
  }
}

export function ObsidianCallout({
  meta,
  titleNodes,
  foldMode,
  children,
}: {
  meta: CalloutMeta;
  titleNodes: React.ReactNode;
  foldMode: "+" | "-" | "";
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(foldMode === "-");
  const collapsible = foldMode === "+" || foldMode === "-";

  useEffect(() => {
    setCollapsed(foldMode === "-");
  }, [foldMode]);

  return (
    <div
      className="my-3 rounded-xl border-l-4 px-3.5 py-2.5 text-[13px]"
      style={{
        backgroundColor: meta.bg,
        borderLeftColor: meta.color,
        borderTop: "1px solid var(--border-subtle)",
        borderRight: "1px solid var(--border-subtle)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      {collapsible ? (
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
          className="flex w-full items-center gap-1.5 text-left font-semibold text-xs cursor-pointer select-none"
          style={{ color: meta.color }}
        >
          <CalloutIcon kind={meta.icon} color={meta.color} />
          <span className="flex-1">{titleNodes}</span>
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      ) : (
        <div
          className="flex items-center gap-1.5 font-semibold text-xs"
          style={{ color: meta.color }}
        >
          <CalloutIcon kind={meta.icon} color={meta.color} />
          <span className="flex-1">{titleNodes}</span>
        </div>
      )}
      {!collapsed && children && (
        <div className="mt-1.5 space-y-1 [&>p:last-child]:mb-0">{children}</div>
      )}
    </div>
  );
}

/**
 * Split the first paragraph's inline children at the first newline or <br />
 * so formatted Callout titles like `> [!tip] **Bold** title` stay in the header.
 */
export function splitFirstLineChildren(nodes: React.ReactNode[]): {
  firstLine: React.ReactNode[];
  rest: React.ReactNode[];
} {
  const firstLine: React.ReactNode[] = [];
  const rest: React.ReactNode[] = [];
  let inRest = false;

  for (const child of nodes) {
    if (inRest) {
      rest.push(child);
      continue;
    }
    if (React.isValidElement(child) && child.type === "br") {
      inRest = true;
      continue;
    }
    if (typeof child === "string") {
      const nlIdx = child.indexOf("\n");
      if (nlIdx >= 0) {
        const before = child.slice(0, nlIdx);
        const after = child.slice(nlIdx + 1);
        if (before) firstLine.push(before);
        if (after) rest.push(after);
        inRest = true;
        continue;
      }
    }
    firstLine.push(child);
  }

  return { firstLine, rest };
}
