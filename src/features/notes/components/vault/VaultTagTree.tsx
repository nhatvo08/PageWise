"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Hash, FileText } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";

interface TagTreeNode {
  name: string;
  fullPath: string;
  noteIds: Set<string>;
  children: Map<string, TagTreeNode>;
}

interface VaultTagTreeProps {
  notes: NoteItem[];
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  onOpenNote: (note: NoteItem) => void;
}

export function VaultTagTree({
  notes,
  selectedTag,
  onSelectTag,
  onOpenNote,
}: VaultTagTreeProps) {
  const { t } = useApp();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const tree = useMemo(() => {
    const root = new Map<string, TagTreeNode>();
    for (const note of notes) {
      for (const raw of note.tags) {
        const clean = raw.trim();
        if (!clean) continue;
        const parts = clean.split("/").filter(Boolean);
        let curMap = root;
        let pathAcc = "";
        for (const seg of parts) {
          pathAcc = pathAcc ? `${pathAcc}/${seg}` : seg;
          const key = seg.toLowerCase();
          let node = curMap.get(key);
          if (!node) {
            node = {
              name: seg,
              fullPath: pathAcc,
              noteIds: new Set(),
              children: new Map(),
            };
            curMap.set(key, node);
          }
          node.noteIds.add(note.id);
          curMap = node.children;
        }
      }
    }
    return root;
  }, [notes]);

  const matchingNotes = useMemo(() => {
    if (!selectedTag) return [];
    const lower = selectedTag.toLowerCase();
    return notes.filter((n) =>
      n.tags.some((tg) => {
        const tl = tg.toLowerCase();
        return tl === lower || tl.startsWith(`${lower}/`);
      })
    );
  }, [notes, selectedTag]);

  const renderNodes = (map: Map<string, TagTreeNode>, depth: number) => {
    const sorted = Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return sorted.map((node) => {
      const hasKids = node.children.size > 0;
      const isOpen = expanded[node.fullPath] ?? true;
      const active = selectedTag.toLowerCase() === node.fullPath.toLowerCase();
      return (
        <div key={node.fullPath}>
          <div
            onClick={() => onSelectTag(active ? "" : node.fullPath)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${depth * 14 + 8}px`,
              backgroundColor: active ? "var(--accent-soft)" : undefined,
              color: active ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            {hasKids ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((p) => ({ ...p, [node.fullPath]: !isOpen }));
                }}
                className="cursor-pointer"
              >
                {isOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </button>
            ) : (
              <Hash className="h-3 w-3 opacity-60 shrink-0" />
            )}
            <span className="flex-1 truncate font-medium">{node.name}</span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              {node.noteIds.size}
            </span>
          </div>
          {hasKids && isOpen && renderNodes(node.children, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className="border-b px-3 py-2 text-[11px] font-bold uppercase tracking-wider shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        {t("vaultTags")}
      </div>

      <div className="flex-1 overflow-y-auto px-1.5 py-2 space-y-0.5">
        {tree.size === 0 ? (
          <p
            className="px-3 py-6 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            #tag / #parent/child
          </p>
        ) : (
          renderNodes(tree, 0)
        )}

        {selectedTag && (
          <div
            className="mt-3 border-t pt-2 space-y-1"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between px-2">
              <span
                className="text-[10px] font-semibold uppercase"
                style={{ color: "var(--accent)" }}
              >
                #{selectedTag} ({matchingNotes.length})
              </span>
              <button
                type="button"
                onClick={() => onSelectTag("")}
                className="text-[10px] underline cursor-pointer opacity-70 hover:opacity-100"
              >
                ×
              </button>
            </div>
            {matchingNotes.length === 0 ? (
              <p
                className="px-2 py-2 text-[11px] italic"
                style={{ color: "var(--text-muted)" }}
              >
                0
              </p>
            ) : (
              matchingNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onOpenNote(n)}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FileText className="h-3 w-3 shrink-0 opacity-60" />
                  <span className="truncate">{n.title || "Untitled"}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
