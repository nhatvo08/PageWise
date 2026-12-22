import { apiFetch } from "@/shared/api/http-client";
export const endpoint = "/api/chat/extensions";
export const extensionsChanged = () => window.dispatchEvent(new Event("pagewise:plugins-changed"));
export async function changeExtension<T = unknown>(path: string, body?: unknown, method = "POST") {
  const result = await apiFetch<T>(endpoint + path, { body, method });
  extensionsChanged();
  return result;
}
