import { useCallback, useEffect, useState } from "react";
import { usePreferences, usePreferenceDefault } from "@/features/settings";

export function useVaultPanels(activeTab: string | null) {
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [inspector, setInspector] = usePreferenceDefault(usePreferences().vaultInspector);

  useEffect(() => {
    const query = matchMedia("(max-width: 767px)");
    const sync = () => {
      setCompact(query.matches);
      setDrawer(null);
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const closeDrawer = useCallback(() => setDrawer(null), []);
  useEffect(closeDrawer, [activeTab, closeDrawer]);
  useEffect(() => {
    if (!drawer) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeDrawer();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [drawer, closeDrawer]);

  const setSidebarOpen = useCallback((open: boolean) => {
    if (compact) setDrawer(open ? "left" : null);
    else setSidebar(open);
  }, [compact]);

  return {
    compact, closeDrawer, setSidebarOpen,
    sidebarOpen: compact ? drawer === "left" : sidebar,
    inspectorOpen: compact ? drawer === "right" : inspector,
    toggleInspector: () => {
      if (compact) setDrawer(drawer === "right" ? null : "right");
      else setInspector(!inspector);
    },
  };
}
