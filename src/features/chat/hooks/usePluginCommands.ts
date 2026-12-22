"use client";

import { useEffect, useState } from "react";
import { fetchPluginCommands, pluginsChanged } from "../plugins/api";
import { buildPluginCommands, type PluginSlashCommand } from "../plugins/commands";
import type { PluginSurface } from "../plugins/manifest";

export function usePluginCommands(surface: PluginSurface, projectId?: string | null, assistantId?: string | null) {
  const [commands, setCommands] = useState<PluginSlashCommand[]>([]);
  useEffect(() => {
    let controller: AbortController;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      void fetchPluginCommands(surface, signal, projectId, assistantId).then(({ commands }) => {
        if (!signal.aborted) setCommands(buildPluginCommands(commands));
      }).catch(() => {
        if (!signal.aborted) setCommands([]);
      });
    };
    refresh();
    window.addEventListener(pluginsChanged, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener(pluginsChanged, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [surface, projectId, assistantId]);
  return commands;
}
