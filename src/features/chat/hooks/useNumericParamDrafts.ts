"use client";

import { useEffect, useState } from "react";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import type { ChatRuntimeOptions } from "../schemas";

function useClampedNumericDraft(
  value: number | null | undefined,
  min: number,
  max: number,
  onCommit: (next: number | null) => void
) {
  const [draft, setDraft] = useState<string>(value != null ? String(value) : "");

  useEffect(() => {
    setDraft(value != null ? String(value) : "");
  }, [value]);

  const onChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onCommit(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onCommit(Math.round(parsed));
    }
  };

  const onBlur = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      onCommit(null);
      setDraft("");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      onCommit(null);
      setDraft("");
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
    onCommit(clamped);
    setDraft(String(clamped));
  };

  return { draft, onChange, onBlur };
}

export function useNumericParamDrafts(
  runtimeOptions: ChatRuntimeOptions,
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void
) {
  const maxTokens = useClampedNumericDraft(
    runtimeOptions.maxTokens,
    AI_PARAM_LIMITS.MIN_MAX_TOKENS,
    AI_PARAM_LIMITS.MAX_MAX_TOKENS,
    (v) => onChangeRuntimeOptions({ maxTokens: v })
  );
  const thinkingBudget = useClampedNumericDraft(
    runtimeOptions.thinkingBudget,
    AI_PARAM_LIMITS.MIN_THINKING_BUDGET,
    AI_PARAM_LIMITS.MAX_THINKING_BUDGET,
    (v) => onChangeRuntimeOptions({ thinkingBudget: v })
  );
  return {
    maxTokensDraft: maxTokens.draft,
    handleMaxTokensChange: maxTokens.onChange,
    handleMaxTokensBlur: maxTokens.onBlur,
    thinkingBudgetDraft: thinkingBudget.draft,
    handleThinkingBudgetChange: thinkingBudget.onChange,
    handleThinkingBudgetBlur: thinkingBudget.onBlur,
  };
}
