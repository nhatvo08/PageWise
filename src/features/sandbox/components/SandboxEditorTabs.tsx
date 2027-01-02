"use client";

import React from "react";
import { Database, FileCode2, FileJson, FileText, Globe, Image as ImageIcon, X } from "lucide-react";

interface SandboxEditorTabsProps {
  openTabs: string[];
  activePath: string | null;
  dirtyPaths: Set<string>;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
}

function TabIcon({ path }: { path: string }) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (["html", "htm", "tsx", "jsx"].includes(ext)) return <Globe className="h-3 w-3 shrink-0 text-sky-500" />;
  if (["sql", "sqlite", "db", "csv", "xlsx"].includes(ext)) return <Database className="h-3 w-3 shrink-0 text-amber-500" />;
  if (["json", "yaml", "yml"].includes(ext)) return <FileJson className="h-3 w-3 shrink-0 text-emerald-500" />;
  if (["png", "jpg", "jpeg", "svg", "webp"].includes(ext)) return <ImageIcon className="h-3 w-3 shrink-0 text-purple-500" />;
  if (["py", "js", "ts", "css", "sh"].includes(ext)) return <FileCode2 className="h-3 w-3 shrink-0 text-[var(--accent)]" />;
  return <FileText className="h-3 w-3 shrink-0 opacity-65" />;
}

export const SandboxEditorTabs = React.memo(function SandboxEditorTabs({
  openTabs,
  activePath,
  dirtyPaths,
  onSelectTab,
  onCloseTab,
}: SandboxEditorTabsProps) {
  if (openTabs.length === 0) return null;

  return (
    <div
      className="flex items-center gap-0.5 overflow-x-auto border-b px-1.5 pt-1 shrink-0 select-none"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
      role="tablist"
      aria-label="Open files"
    >
      {openTabs.map((tabPath) => {
        const active = tabPath === activePath;
        const dirty = dirtyPaths.has(tabPath);
        const fileName = tabPath.split("/").pop() || tabPath;
        return (
          <div
            key={tabPath}
            role="tab"
            aria-selected={active}
            title={tabPath}
            onClick={() => onSelectTab(tabPath)}
            onMouseDown={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                onCloseTab(tabPath);
              }
            }}
            className="group flex items-center gap-1.5 rounded-t-lg border-x border-t px-2.5 py-1 text-[11.5px] font-mono cursor-pointer transition-colors max-w-[190px] shrink-0"
            style={{
              backgroundColor: active ? "var(--bg-primary)" : "transparent",
              borderColor: active ? "var(--border-subtle)" : "transparent",
              color: active ? "var(--text-primary)" : "var(--text-muted)",
              marginBottom: active ? "-1px" : "0",
            }}
          >
            <TabIcon path={tabPath} />
            <span className="truncate">{fileName}</span>
            {dirty && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
                aria-label="Unsaved"
              />
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tabPath);
              }}
              aria-label={`Close ${fileName}`}
              className="rounded p-0.5 opacity-0 group-hover:opacity-80 hover:!opacity-100 hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
});
