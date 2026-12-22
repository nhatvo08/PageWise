"use client";

import { useId } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UrlRenderMode } from "../schemas";

interface Props {
  value: UrlRenderMode;
  onChange: (value: UrlRenderMode) => void;
  disabled: boolean;
}

export function UrlRenderSelect({ value, onChange, disabled }: Props) {
  const { t } = useApp();
  const hint = useId();
  return (
    <div className="space-y-1 text-xs">
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{t("importUrlMode")}</span>
        <select
          value={value}
          disabled={disabled}
          aria-describedby={hint}
          onChange={e => onChange(e.target.value as UrlRenderMode)}
          className="rounded-lg border border-border-subtle bg-bg-primary px-2 py-1.5 text-text-primary focus:border-accent"
        >
          <option value="auto">{t("importUrlModeAuto")}</option>
          <option value="javascript">{t("importUrlModeJs")}</option>
          <option value="static">{t("importUrlModeStatic")}</option>
        </select>
      </label>
      <p id={hint} className="text-text-secondary">
        {t(value === "auto" ? "importUrlHintAuto" : value === "javascript" ? "importUrlHintJs" : "importUrlHintStatic")}
      </p>
    </div>
  );
}
