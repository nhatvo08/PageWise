"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  sanitizeCustomBody,
  sanitizeCustomQueryParams,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import type { ProviderFormState } from "../types";

interface ProviderRequestOverridesSectionProps {
  form: ProviderFormState;
  onChange: (next: ProviderFormState) => void;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function formatJsonObject(value: unknown): string {
  if (!isPlainObject(value) || Object.keys(value).length === 0) return "{}";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "{}";
  }
}

export function ProviderRequestOverridesSection({
  form,
  onChange,
}: ProviderRequestOverridesSectionProps) {
  const { t } = useApp();
  const opts = form.options;
  const patchOptions = (patch: Partial<AiProviderOptions>) => {
    onChange({ ...form, options: { ...opts, ...patch } });
  };

  const [bodyDraft, setBodyDraft] = useState(() =>
    formatJsonObject(opts.customBody)
  );
  const [bodyError, setBodyError] = useState<string | null>(null);
  const bodyFocusedRef = useRef(false);

  const [queryDraft, setQueryDraft] = useState(() =>
    formatJsonObject(opts.customQueryParams)
  );
  const [queryError, setQueryError] = useState<string | null>(null);
  const queryFocusedRef = useRef(false);

  useEffect(() => {
    if (bodyFocusedRef.current) return;
    setBodyDraft(formatJsonObject(opts.customBody));
    setBodyError(null);
  }, [opts.customBody]);

  useEffect(() => {
    if (queryFocusedRef.current) return;
    setQueryDraft(formatJsonObject(opts.customQueryParams));
    setQueryError(null);
  }, [opts.customQueryParams]);

  const handleBodyChange = (raw: string) => {
    setBodyDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setBodyError(null);
      patchOptions({ customBody: {} });
      return;
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!isPlainObject(parsed)) {
        setBodyError(t("advJsonObjectRequired"));
        return;
      }
      setBodyError(null);
      patchOptions({ customBody: sanitizeCustomBody(parsed) });
    } catch {
      setBodyError(t("advJsonInvalid"));
    }
  };

  const handleQueryChange = (raw: string) => {
    setQueryDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setQueryError(null);
      patchOptions({ customQueryParams: {} });
      return;
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!isPlainObject(parsed)) {
        setQueryError(t("advJsonObjectRequired"));
        return;
      }
      const stringified: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (
          typeof value !== "string" &&
          typeof value !== "number" &&
          typeof value !== "boolean"
        ) {
          setQueryError(t("advJsonQueryValueHint"));
          return;
        }
        stringified[key] = String(value);
      }
      setQueryError(null);
      patchOptions({
        customQueryParams: sanitizeCustomQueryParams(stringified),
      });
    } catch {
      setQueryError(t("advJsonInvalid"));
    }
  };

  return (
    <div
      className="rounded-lg border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div>
        <h4
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("advRequestTitle")}
        </h4>
        <p
          className="text-[11px] mt-0.5"
          style={{ color: "var(--text-muted)" }}
        >
          {t("advRequestSubtitle")}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">
          {t("advRequestBodyLabel")}
        </label>
        <textarea
          rows={5}
          spellCheck={false}
          value={bodyDraft}
          onFocus={() => {
            bodyFocusedRef.current = true;
          }}
          onBlur={() => {
            bodyFocusedRef.current = false;
            if (!bodyError) setBodyDraft(formatJsonObject(opts.customBody));
          }}
          onChange={(e) => handleBodyChange(e.target.value)}
          className="w-full rounded-lg border px-3 py-2 text-xs font-mono outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: bodyError ? "var(--danger)" : "var(--border-subtle)",
          }}
        />
        <p
          className="text-[11px]"
          style={{ color: bodyError ? "var(--danger)" : "var(--text-muted)" }}
        >
          {bodyError || t("advRequestBodyHint")}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">
          {t("advRequestQueryLabel")}
        </label>
        <textarea
          rows={3}
          spellCheck={false}
          value={queryDraft}
          onFocus={() => {
            queryFocusedRef.current = true;
          }}
          onBlur={() => {
            queryFocusedRef.current = false;
            if (!queryError) {
              setQueryDraft(formatJsonObject(opts.customQueryParams));
            }
          }}
          onChange={(e) => handleQueryChange(e.target.value)}
          className="w-full rounded-lg border px-3 py-2 text-xs font-mono outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: queryError
              ? "var(--danger)"
              : "var(--border-subtle)",
          }}
        />
        <p
          className="text-[11px]"
          style={{
            color: queryError ? "var(--danger)" : "var(--text-muted)",
          }}
        >
          {queryError || t("advRequestQueryHint")}
        </p>
      </div>
    </div>
  );
}
