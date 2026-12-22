import { apiFetch } from "@/shared/api/http-client";
import type { ChatPluginManifest, InstalledChatPlugin, PluginSurface } from "./manifest";
import type { PluginCommand } from "./commands";

const endpoint = "/api/chat/plugins";
export const pluginsChanged = "pagewise:plugins-changed";

export function fetchChatPlugins() {
  return apiFetch<{ plugins: InstalledChatPlugin[] }>(endpoint);
}

export function fetchPluginCommands(surface: PluginSurface, signal: AbortSignal, projectId?: string | null, assistantId?: string | null) {
  const query = new URLSearchParams({ surface, projectId: projectId ?? "", assistantId: assistantId ?? "" });
  return apiFetch<{ commands: PluginCommand[] }>(endpoint + "?" + query, { signal });
}

export async function saveChatPlugin(manifest: ChatPluginManifest, editingId?: string) {
  await apiFetch(endpoint, editingId
    ? { method: "PATCH", body: { id: editingId, manifest } }
    : { method: "POST", body: manifest });
  window.dispatchEvent(new Event(pluginsChanged));
}

export async function setPluginEnabled(id: string, enabled: boolean) {
  await apiFetch(endpoint, { method: "PATCH", body: { id, enabled } });
  window.dispatchEvent(new Event(pluginsChanged));
}

export async function uninstallPlugin(id: string) {
  await apiFetch(endpoint + "?id=" + encodeURIComponent(id), { method: "DELETE" });
  window.dispatchEvent(new Event(pluginsChanged));
}
