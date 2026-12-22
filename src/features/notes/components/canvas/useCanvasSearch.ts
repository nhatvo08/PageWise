"use client";

import { useCallback, useMemo, useState } from "react";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { CANVAS_SEARCH_NOTE_SNIPPET_CHARS } from "../../schemas";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import type { CanvasController } from "./useCanvasController";

interface UseCanvasSearchOptions {
  ctrl: CanvasController;
  noteMap: Map<string, NoteItem>;
}

function replaceTextOccurrences(
  value: string,
  needle: string,
  replacement: string,
  caseSensitive: boolean
): { next: string; count: number } {
  if (!value) return { next: value, count: 0 };
  if (caseSensitive) {
    if (!value.includes(needle)) return { next: value, count: 0 };
    const parts = value.split(needle);
    return { next: parts.join(replacement), count: parts.length - 1 };
  }
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, "gi");
  let count = 0;
  const next = value.replace(re, () => {
    count++;
    return replacement;
  });
  return { next, count };
}

export function useCanvasSearch({ ctrl, noteMap }: UseCanvasSearchOptions) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIdx, setSearchIdx] = useState(0);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return ctrl.data.nodes.filter((n) => {
      const linked = n.pwNoteId ? noteMap.get(n.pwNoteId) : undefined;
      const dataText = n.pwData ? Object.entries(n.pwData).flat().join(" ") : "";
      const tagsText = n.pwTags ? n.pwTags.join(" ") : "";
      const tableRowsText = n.pwTableRows ? n.pwTableRows.join(" ") : "";
      const tableDataText = n.pwTableData
        ? n.pwTableData.rows.flat().join(" ")
        : "";
      const haystack = [
        n.label || "",
        (n.text || "").slice(0, CANVAS_SEARCH_NOTE_SNIPPET_CHARS),
        n.file || "",
        n.url || "",
        tagsText,
        dataText,
        tableRowsText,
        tableDataText,
        linked?.title || "",
        (linked?.content || "").slice(0, CANVAS_SEARCH_NOTE_SNIPPET_CHARS),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [ctrl.data.nodes, noteMap, searchQuery]);

  const searchMatchIds = useMemo(
    () => new Set(searchMatches.map((n) => n.id)),
    [searchMatches]
  );
  const safeSearchIdx =
    searchMatches.length > 0 ? searchIdx % searchMatches.length : 0;
  const activeSearchNode = searchMatches[safeSearchIdx] ?? null;

  const focusNode = useCallback(
    (node: JsonCanvasNode | undefined) => {
      if (!node) return;
      ctrl.setSelectedNodeIds(new Set([node.id]));
      ctrl.setSelectedEdgeId(null);
      ctrl.panToWorld(
        node.x + node.width / 2,
        node.y + getEffectiveNodeHeight(node) / 2,
        Math.max(0.85, Math.min(1.2, ctrl.camRef.current.zoom))
      );
    },
    [ctrl]
  );

  const handleNext = useCallback(() => {
    if (searchMatches.length === 0) return;
    const next = (safeSearchIdx + 1) % searchMatches.length;
    setSearchIdx(next);
    focusNode(searchMatches[next]);
  }, [focusNode, safeSearchIdx, searchMatches]);

  const handlePrev = useCallback(() => {
    if (searchMatches.length === 0) return;
    const prev = (safeSearchIdx - 1 + searchMatches.length) % searchMatches.length;
    setSearchIdx(prev);
    focusNode(searchMatches[prev]);
  }, [focusNode, safeSearchIdx, searchMatches]);

  const handleReplaceAllText = useCallback(
    (find: string, replace: string, caseSensitive = false): number => {
      const needle = find.trim();
      if (!needle) return 0;
      let count = 0;
      const lockedLayers = ctrl.layerLookup.lockedLayerIds;
      ctrl.mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (isNodeEffectivelyLocked(n, lockedLayers)) return n;
          let hit = false;
          let nextText = n.text;
          let nextLabel = n.label;
          let nextTableRows = n.pwTableRows;
          let nextTableData = n.pwTableData;

          if (n.text) {
            const r = replaceTextOccurrences(n.text, needle, replace, caseSensitive);
            if (r.count > 0) {
              nextText = r.next;
              count += r.count;
              hit = true;
            }
          }
          if (n.label) {
            const r = replaceTextOccurrences(n.label, needle, replace, caseSensitive);
            if (r.count > 0) {
              nextLabel = r.next;
              count += r.count;
              hit = true;
            }
          }
          if (n.pwTableRows && n.pwTableRows.length > 0) {
            let rowHit = false;
            const mapped = n.pwTableRows.map((row) => {
              const r = replaceTextOccurrences(row, needle, replace, caseSensitive);
              if (r.count > 0) {
                count += r.count;
                rowHit = true;
              }
              return r.next;
            });
            if (rowHit) {
              nextTableRows = mapped;
              hit = true;
            }
          }
          if (n.pwTableData && n.pwTableData.rows.length > 0) {
            let cellHit = false;
            const mappedRows = n.pwTableData.rows.map((row) =>
              row.map((cell) => {
                const r = replaceTextOccurrences(cell, needle, replace, caseSensitive);
                if (r.count > 0) {
                  count += r.count;
                  cellHit = true;
                }
                return r.next;
              })
            );
            if (cellHit) {
              nextTableData = { ...n.pwTableData, rows: mappedRows };
              hit = true;
            }
          }
          return hit
            ? {
                ...n,
                text: nextText,
                label: nextLabel,
                pwTableRows: nextTableRows,
                pwTableData: nextTableData,
              }
            : n;
        }),
        edges: prev.edges.map((e) => {
          if (!e.label) return e;
          const r = replaceTextOccurrences(e.label, needle, replace, caseSensitive);
          if (r.count > 0) {
            count += r.count;
            return { ...e, label: r.next };
          }
          return e;
        }),
      }));
      return count;
    },
    [ctrl]
  );

  return {
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    setSearchIdx,
    searchMatches,
    searchMatchIds,
    safeSearchIdx,
    activeSearchNode,
    focusNode,
    handleNext,
    handlePrev,
    handleReplaceAllText,
  };
}
