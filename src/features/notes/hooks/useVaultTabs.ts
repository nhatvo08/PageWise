import { useEffect, useCallback } from "react";
import type { NoteCanvasItem, NoteItem } from "@/contracts";
import type { VaultTab, NavHistoryState } from "./useVaultState";

interface UseVaultTabsArgs {
  locale: "vi" | "en";
  setTabs: React.Dispatch<React.SetStateAction<VaultTab[]>>;
  setNavHistory: React.Dispatch<React.SetStateAction<NavHistoryState>>;
  setActiveTabKeyState: React.Dispatch<React.SetStateAction<string | null>>;
  setSplitTabKey: React.Dispatch<React.SetStateAction<string | null>>;
  tabs: VaultTab[];
  activeTabKey: string | null;
  splitTabKey: string | null;
  navHistory: NavHistoryState;
}

export function useVaultTabs({
  locale, setTabs, setNavHistory, setActiveTabKeyState, setSplitTabKey, tabs, activeTabKey,
  splitTabKey, navHistory,
}: UseVaultTabsArgs) {
  useEffect(() => {
    const graphLabel = locale === "vi" ? "Đồ thị tri thức" : "Knowledge Graph";
    const synthLabel =
      locale === "vi" ? "Tổng hợp liên tài liệu" : "Cross-Doc AI";
    setTabs((prev) =>
      prev.map((t) => {
        if (t.key === "graph:global") return { ...t, title: graphLabel };
        if (t.key === "synthesis:crossdoc") return { ...t, title: synthLabel };
        return t;
      })
    );
  }, [locale, setTabs]);

  const pushHistory = useCallback((tabKey: string) => {
    setNavHistory((prev) => {
      const sliced = prev.stack.slice(0, prev.index + 1);
      if (sliced[sliced.length - 1] === tabKey) return prev;
      const next = [...sliced, tabKey].slice(-40);
      return { stack: next, index: next.length - 1 };
    });
  }, [setNavHistory]);

  const selectTab = useCallback(
    (key: string | null) => {
      setActiveTabKeyState(key);
      if (key) pushHistory(key);
    },
    [pushHistory, setActiveTabKeyState]
  );

  const openTab = useCallback(
    (tab: VaultTab, options?: { inSplit?: boolean }) => {
      setTabs((prev) => {
        const exists = prev.find((t) => t.key === tab.key);
        if (exists) {
          return prev.map((t) =>
            t.key === tab.key ? { ...t, title: tab.title } : t
          );
        }
        return [...prev, tab];
      });
      if (options?.inSplit) {
        setSplitTabKey(tab.key);
      } else {
        setActiveTabKeyState(tab.key);
        pushHistory(tab.key);
      }
    },
    [pushHistory, setActiveTabKeyState, setSplitTabKey, setTabs]
  );

  const openNoteTab = useCallback(
    (note: NoteItem, options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: `note:${note.id}`,
          kind: "note",
          entityId: note.id,
          title: note.title.trim() || "Untitled",
        },
        options
      );
    },
    [openTab]
  );

  const openGraphTab = useCallback(
    (options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: "graph:global",
          kind: "graph",
          title: locale === "vi" ? "Đồ thị tri thức" : "Knowledge Graph",
        },
        options
      );
    },
    [openTab, locale]
  );

  const openSynthesisTab = useCallback(
    (options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: "synthesis:crossdoc",
          kind: "synthesis",
          title: locale === "vi" ? "Tổng hợp liên tài liệu" : "Cross-Doc AI",
        },
        options
      );
    },
    [openTab, locale]
  );

  const openCanvasTab = useCallback(
    (canvas: NoteCanvasItem, options?: { inSplit?: boolean }) => {
      openTab(
        {
          key: `canvas:${canvas.id}`,
          kind: "canvas",
          entityId: canvas.id,
          title: canvas.title,
        },
        options
      );
    },
    [openTab]
  );

  const closeTab = useCallback(
    (key: string) => {
      const idx = tabs.findIndex((t) => t.key === key);
      const nextTabs = tabs.filter((t) => t.key !== key);
      setTabs(nextTabs);
      if (activeTabKey === key) {
        const fallback = nextTabs[Math.max(0, idx - 1)]?.key ?? null;
        setActiveTabKeyState(fallback);
      }
      if (splitTabKey === key) {
        setSplitTabKey(null);
      }
      setNavHistory((prev) => {
        const nextStack: string[] = [];
        let nextIndex = -1;
        for (let i = 0; i < prev.stack.length; i++) {
          const item = prev.stack[i];
          if (item === key) continue;
          // Collapse adjacent duplicate entries created by removing an intermediate tab
          if (nextStack.length > 0 && nextStack[nextStack.length - 1] === item) {
            if (i <= prev.index) nextIndex = nextStack.length - 1;
            continue;
          }
          nextStack.push(item);
          if (i <= prev.index) {
            nextIndex = nextStack.length - 1;
          }
        }
        return {
          stack: nextStack,
          index: nextStack.length === 0 ? -1 : Math.max(0, nextIndex),
        };
      });
    },
    [
      tabs, setTabs, activeTabKey, splitTabKey, setNavHistory, setActiveTabKeyState,
      setSplitTabKey,
    ]
  );

  const navigateBack = useCallback(() => {
    const openKeySet = new Set(tabs.map((t) => t.key));
    let targetIdx = navHistory.index - 1;
    while (targetIdx >= 0 && !openKeySet.has(navHistory.stack[targetIdx])) {
      targetIdx--;
    }
    if (targetIdx < 0) return;
    const targetKey = navHistory.stack[targetIdx];
    setNavHistory((prev) => ({ ...prev, index: targetIdx }));
    setActiveTabKeyState(targetKey);
  }, [navHistory.index, navHistory.stack, setActiveTabKeyState, setNavHistory, tabs]);

  const navigateForward = useCallback(() => {
    const openKeySet = new Set(tabs.map((t) => t.key));
    let targetIdx = navHistory.index + 1;
    while (
      targetIdx < navHistory.stack.length &&
      !openKeySet.has(navHistory.stack[targetIdx])
    ) {
      targetIdx++;
    }
    if (targetIdx >= navHistory.stack.length) return;
    const targetKey = navHistory.stack[targetIdx];
    setNavHistory((prev) => ({ ...prev, index: targetIdx }));
    setActiveTabKeyState(targetKey);
  }, [navHistory.index, navHistory.stack, setActiveTabKeyState, setNavHistory, tabs]);

  return {
    openNoteTab, closeTab, openCanvasTab, selectTab, openGraphTab, openSynthesisTab,
    navigateBack, navigateForward,
  };
}
