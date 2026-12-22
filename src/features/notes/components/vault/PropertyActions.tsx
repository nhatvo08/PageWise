"use client";

import { X, Plus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface PropertyActionsProps {
  t: ReturnType<typeof useApp>["t"];
  propEntries: [string, string][];
  properties: Record<string, string>;
  onChangeProperties: (props: Record<string, string>) => void;
  newPropKey: string;
  setNewPropKey: React.Dispatch<React.SetStateAction<string>>;
  propError: string | null;
  setPropError: React.Dispatch<React.SetStateAction<string | null>>;
  newPropVal: string;
  setNewPropVal: React.Dispatch<React.SetStateAction<string>>;
  addProperty: () => void;
}

export function PropertyActions({
  t, propEntries, properties, onChangeProperties, newPropKey, setNewPropKey, propError,
  setPropError, newPropVal, setNewPropVal, addProperty,
}: PropertyActionsProps) {
  return (
    <div className="space-y-1.5">
      <div
        className="text-[10px] font-semibold uppercase tracking-wide"
        style={{ color: "var(--text-muted)" }}
      >
        {t("vaultPropCustom")}
      </div>

      {propEntries.length > 0 && (
        <div className="space-y-1">
          {propEntries.map(([k, v]) => (
            <div
              key={k}
              className="flex items-center gap-2 rounded-lg border px-2 py-1 text-[11px] min-w-0"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span
                className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] max-w-[140px] truncate"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-muted)",
                }}
                title={k}
              >
                {k}
              </span>
              <span className="min-w-0 flex-1 truncate" title={v}>
                {v}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = { ...properties };
                  delete next[k];
                  onChangeProperties(next);
                }}
                aria-label={`Remove property ${k}`}
                className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <input
          value={newPropKey}
          onChange={(e) => {
            setNewPropKey(e.target.value);
            if (propError) setPropError(null);
          }}
          placeholder={t("vaultPropKeyPlaceholder")}
          className="w-28 min-w-0 shrink-0 rounded-lg border px-2 py-1 text-[11px] font-mono outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: propError
              ? "var(--danger)"
              : "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <input
          value={newPropVal}
          onChange={(e) => setNewPropVal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addProperty()}
          placeholder={t("vaultPropValuePlaceholder")}
          className="min-w-[110px] flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="button"
          onClick={addProperty}
          disabled={!newPropKey.trim() || !newPropVal.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:opacity-45"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Plus className="h-3 w-3" />
          <span>{t("vaultAddProperty")}</span>
        </button>
      </div>
      {propError && (
        <p className="text-[10px]" style={{ color: "var(--danger)" }}>
          {propError}
        </p>
      )}
    </div>
  );
}
