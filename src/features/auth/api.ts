import { apiFetch } from "@/shared/api/http-client";
import type { Credentials } from "./schemas";

export const signIn = (body: Credentials) => apiFetch("/api/auth", { method: "POST", body });
export const signOut = () => apiFetch("/api/auth", { method: "DELETE" });

export function reloadSession() {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("pw_session");
    channel.postMessage("changed");
    channel.close();
  }
  window.location.reload();
}
