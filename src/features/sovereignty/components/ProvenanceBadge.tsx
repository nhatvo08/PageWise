"use client";

import { CheckCircle2, Lock, Sparkles, User, BookOpen } from "lucide-react";
import type { PrivacyScope, ProvenanceOrigin } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

export interface ProvenanceBadgeProps {
  origin: ProvenanceOrigin;
  privacyMode?: PrivacyScope;
  onVerify?: () => void;
  verifying?: boolean;
}

const ORIGIN_STYLES: Record<ProvenanceOrigin, string> = {
  source: "border-border bg-bg-secondary text-text-secondary",
  human: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ai_inferred: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ai_verified_by_human: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
};

export function ProvenanceBadge({
  origin,
  privacyMode,
  onVerify,
  verifying = false,
}: ProvenanceBadgeProps) {
  const { t } = useApp();

  const label =
    origin === "source"
      ? t("sovOriginSource")
      : origin === "human"
        ? t("sovOriginHuman")
        : origin === "ai_inferred"
          ? t("sovOriginAiInferred")
          : t("sovOriginAiVerified");

  const Icon =
    origin === "source"
      ? BookOpen
      : origin === "human"
        ? User
        : origin === "ai_inferred"
          ? Sparkles
          : CheckCircle2;

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${ORIGIN_STYLES[origin]}`}
      >
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
      {privacyMode === "local_only" && (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{t("sovLocalOnlyBadge")}</span>
        </span>
      )}
      {origin === "ai_inferred" && onVerify && (
        <button
          type="button"
          disabled={verifying}
          onClick={onVerify}
          className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-text-secondary hover:border-accent hover:text-accent disabled:opacity-50"
        >
          {t("sovVerifyOriginBtn")}
        </button>
      )}
    </span>
  );
}
