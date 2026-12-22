"use client";
import { Sparkles } from "lucide-react";
import type { Text } from "../studio";

export function BuildWithAiButton({ enabled, tab, t }: { enabled: boolean; tab: string; t: Text }) {
  return <button type="button" data-primary disabled={!enabled} title={!enabled ? t.aiOff : t.architect}
    onClick={() => window.location.assign("/chat?new=1&architect=" + encodeURIComponent(tab))}>
    <Sparkles size={15}/>{t.architect}
  </button>;
}
