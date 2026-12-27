"use client";

import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { SaveIndicatorState } from "../types";

export function SectionStatusActions({
  status,
  isVi,
  onReset,
}: {
  status: SaveIndicatorState;
  isVi: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <SaveStatusBadge status={status} />
      <button
        type="button"
        onClick={onReset}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
        style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
      >
        <RotateCcw className="h-3 w-3" />
        <span>{isVi ? "Mặc định" : "Reset"}</span>
      </button>
    </div>
  );
}

export function SaveStatusBadge({ status }: { status: SaveIndicatorState }) {
  const { t } = useApp();
  if (status === "idle") return null;

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
      style={{
        backgroundColor:
          status === "error"
            ? "var(--danger-soft)"
            : status === "saved"
              ? "var(--accent-soft)"
              : "var(--bg-secondary)",
        color:
          status === "error"
            ? "var(--danger)"
            : status === "saved"
              ? "var(--accent)"
              : "var(--text-secondary)",
      }}
    >
      {status === "saving" && <Loader2 className="h-3 w-3 animate-spin" />}
      {status === "saved" && <CheckCircle2 className="h-3 w-3" />}
      {status === "error" && <AlertCircle className="h-3 w-3" />}
      <span>
        {status === "saving"
          ? t("autoSaveSaving")
          : status === "saved"
            ? t("autoSaveSaved")
            : t("autoSaveError")}
      </span>
    </span>
  );
}
