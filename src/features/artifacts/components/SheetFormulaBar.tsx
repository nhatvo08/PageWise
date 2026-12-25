"use client";

import { useMemo, useRef, useState } from "react";
import { EXCEL_FUNCTIONS, parseCellRef } from "../formula";
import type { SheetPoint } from "../sheet-range";
import { fieldStyle } from "./ArtifactControls";

const REF_COLORS = ["#2563eb", "#dc2626", "#7c3aed", "#059669", "#d97706"];

export interface FormulaHighlight {
  top: number;
  bottom: number;
  left: number;
  right: number;
  color: string;
}

export function extractFormulaRefs(formula: string): FormulaHighlight[] {
  if (!formula.trim().startsWith("=")) return [];
  const matches = [...formula.matchAll(/(?<![\w.])\$?([A-Za-z]{1,3})\$?([1-9]\d*)(?::\$?([A-Za-z]{1,3})\$?([1-9]\d*))?\b(?!\()/g)];
  const out: FormulaHighlight[] = [];
  matches.forEach((m, idx) => {
    const p1 = parseCellRef(m[1] + m[2]);
    const p2 = m[3] && m[4] ? parseCellRef(m[3] + m[4]) : p1;
    if (!p1 || !p2) return;
    out.push({
      top: Math.min(p1.row, p2.row),
      bottom: Math.max(p1.row, p2.row),
      left: Math.min(p1.col, p2.col),
      right: Math.max(p1.col, p2.col),
      color: REF_COLORS[idx % REF_COLORS.length],
    });
  });
  return out;
}

interface SheetFormulaBarProps {
  addressLabel: string;
  raw: string;
  locale: "vi" | "en";
  onChange: (value: string) => void;
  onCommit: () => void;
  onJump: (start: SheetPoint, end?: SheetPoint) => void;
  onFocusFormula?: (focused: boolean) => void;
}

export function SheetFormulaBar({
  addressLabel,
  raw,
  locale,
  onChange,
  onCommit,
  onJump,
  onFocusFormula,
}: SheetFormulaBarProps) {
  const [nameEditing, setNameEditing] = useState<string | null>(null);
  const [acIdx, setAcIdx] = useState(0);
  const [openAc, setOpenAc] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const tokenMatch = useMemo(() => {
    if (!raw.startsWith("=")) return null;
    const m = /([A-Za-z]+)$/.exec(raw);
    if (!m || m[1].length < 1) return null;
    return m[1].toUpperCase();
  }, [raw]);

  const suggestions = useMemo(() => {
    if (!tokenMatch) return [];
    return EXCEL_FUNCTIONS.filter(f => f.name.startsWith(tokenMatch)).slice(0, 7);
  }, [tokenMatch]);

  const showAc = openAc && suggestions.length > 0;

  function applySuggestion(name: string) {
    if (!tokenMatch) return;
    const next = raw.slice(0, raw.length - tokenMatch.length) + name + "(";
    onChange(next);
    setOpenAc(false);
    setAcIdx(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(next.length, next.length);
    });
  }

  function submitNameBox() {
    if (nameEditing === null) return;
    const cleaned = nameEditing.trim().toUpperCase();
    setNameEditing(null);
    const [a, b] = cleaned.split(":");
    const p1 = parseCellRef(a ?? "");
    const p2 = b ? parseCellRef(b) : undefined;
    if (p1) onJump(p1, p2 ?? p1);
  }

  return (
    <div className="relative flex shrink-0 items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-xs">
      <input
        aria-label={locale === "vi" ? "Hộp tên ô" : "Name Box"}
        className={fieldStyle + " w-24 shrink-0 text-center font-mono font-semibold text-[#217346]"}
        value={nameEditing ?? addressLabel}
        onFocus={() => setNameEditing(addressLabel)}
        onChange={e => setNameEditing(e.target.value)}
        onBlur={submitNameBox}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitNameBox();
          } else if (e.key === "Escape") {
            setNameEditing(null);
          }
        }}
      />
      <span className="select-none px-1 font-serif text-sm italic text-[var(--text-muted)]">fx</span>
      <div className="relative flex-1">
        <input
          ref={inputRef}
          aria-label={locale === "vi" ? "Thanh công thức" : "Formula Bar"}
          className={fieldStyle + " w-full font-mono"}
          value={raw}
          placeholder="=SUM(B2:B10) · =XLOOKUP(...) · =SUMIFS(...)"
          onFocus={() => {
            setOpenAc(true);
            onFocusFormula?.(true);
          }}
          onBlur={() => {
            setTimeout(() => setOpenAc(false), 120);
            onFocusFormula?.(false);
          }}
          onChange={e => {
            onChange(e.target.value);
            setOpenAc(true);
            setAcIdx(0);
          }}
          onKeyDown={e => {
            if (showAc) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setAcIdx(i => (i + 1) % suggestions.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setAcIdx(i => (i - 1 + suggestions.length) % suggestions.length);
                return;
              }
              if (e.key === "Tab" || e.key === "Enter") {
                e.preventDefault();
                applySuggestion(suggestions[acIdx]?.name ?? suggestions[0].name);
                return;
              }
              if (e.key === "Escape") {
                setOpenAc(false);
                return;
              }
            }
            if (e.key === "Enter") {
              e.preventDefault();
              onCommit();
            }
          }}
        />
        {showAc && (
          <div className="absolute top-full left-0 z-50 mt-1 w-96 max-w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-xl">
            {suggestions.map((fn, i) => (
              <button
                key={fn.name}
                type="button"
                onMouseDown={e => {
                  e.preventDefault();
                  applySuggestion(fn.name);
                }}
                className={`flex w-full cursor-pointer flex-col px-3 py-1.5 text-left ${
                  i === acIdx ? "bg-[#217346]/15 text-[#217346]" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <span className="font-mono text-xs font-semibold">{fn.signature}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{fn.summary}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
