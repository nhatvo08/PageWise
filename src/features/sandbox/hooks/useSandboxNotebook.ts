"use client";

import { useCallback, useRef, useState } from "react";
import { saveSandboxNotebookApi } from "../api";
import type { SandboxCellKind, SandboxNotebookCell } from "../schemas";
import type { SnippetExecutionOutcome } from "./useSandboxWorkspaceHelpers";

const DEFAULT_CELLS: SandboxNotebookCell[] = [
  { id: "cell_init_1", kind: "python", source: "# PageWise Interactive Notebook\nprint('Ready!')" },
];

export function useSandboxNotebook(args: {
  sessionId: string | null;
  executeCodeSnippet: (opts: {
    kind: "python" | "javascript" | "typescript" | "sql" | "web";
    code: string;
    entryFile?: string;
  }) => Promise<SnippetExecutionOutcome | null>;
}) {
  const { sessionId, executeCodeSnippet } = args;
  const [notebookCells, setNotebookCells] = useState<SandboxNotebookCell[]>([]);
  const cellsRef = useRef<SandboxNotebookCell[]>([]);
  cellsRef.current = notebookCells;
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const execCounterRef = useRef(0);

  const hydrateNotebookCells = useCallback((loaded: SandboxNotebookCell[]) => {
    if (loaded.length > 0) {
      setNotebookCells(loaded);
    } else {
      setNotebookCells((prev) => (prev.length > 0 ? prev : DEFAULT_CELLS));
    }
  }, []);

  const persistNotebookCells = useCallback(
    (nextCells: SandboxNotebookCell[]) => {
      cellsRef.current = nextCells;
      setNotebookCells(nextCells);
      if (!sessionId) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void saveSandboxNotebookApi(sessionId, nextCells).catch(() => {});
      }, 500);
    },
    [sessionId]
  );

  const runNotebookCell = useCallback(
    async (cellId: string) => {
      const cell = cellsRef.current.find((c) => c.id === cellId);
      if (!cell || cell.kind === "markdown") return;
      const res = await executeCodeSnippet({
        kind: cell.kind,
        code: cell.source,
        entryFile: `notebook:${cell.id}`,
      });
      if (!res) return;
      const count = ++execCounterRef.current;
      // Read latest cellsRef so sequential "Run All" never overwrites previous cell outputs
      persistNotebookCells(
        cellsRef.current.map((c) =>
          c.id === cellId ? { ...c, executionCount: count, lastOutcome: res.outcome, ...res } : c
        )
      );
    },
    [executeCodeSnippet, persistNotebookCells]
  );

  const addNotebookCell = useCallback(
    (kind: SandboxCellKind) => {
      const id = `cell_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const defaults: Record<SandboxCellKind, string> = {
        python: "print('Hello from Python cell')",
        javascript: "console.log('Hello from JS cell')",
        typescript: "const total: number = 21 * 2;\nconsole.log('Answer:', total);",
        sql: "SELECT name FROM sqlite_master WHERE type='table';",
        markdown: "### Notes\nDescribe your experiment here.",
      };
      persistNotebookCells([...cellsRef.current, { id, kind, source: defaults[kind] }]);
    },
    [persistNotebookCells]
  );

  return {
    notebookCells,
    setNotebookCells,
    hydrateNotebookCells,
    persistNotebookCells,
    runNotebookCell,
    addNotebookCell,
  };
}
