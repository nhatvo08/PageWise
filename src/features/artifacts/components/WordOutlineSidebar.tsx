"use client";

import { ListTree, X } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import styles from "./word.module.css";

export interface WordHeadingItem {
  name: string;
  level: number;
  pos: number;
  page: number;
}

interface Props {
  headings: WordHeadingItem[];
  activePos: number;
  locale: Locale;
  showPages: boolean;
  onSelect: (pos: number) => void;
  onClose: () => void;
}

export function WordOutlineSidebar({
  headings,
  activePos,
  locale,
  showPages,
  onSelect,
  onClose,
}: Props) {
  const t = translations[locale];

  let activeHeadingPos = -1;
  for (const h of headings) {
    if (h.pos <= activePos + 1) activeHeadingPos = h.pos;
  }

  return (
    <aside className={styles.outlineSidebar} aria-label={t.studioOutline}>
      <div className={styles.outlineHeader}>
        <span className="flex items-center gap-1.5 font-semibold text-xs text-[var(--text-primary)]">
          <ListTree className="size-3.5 text-[var(--accent)]" />
          {t.studioOutline}
        </span>
        <button
          type="button"
          onClick={onClose}
          title={t.studioClose}
          aria-label={t.studioClose}
          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className={styles.outlineList}>
        {headings.length === 0 ? (
          <p className="px-3 py-4 text-[11px] text-[var(--text-muted)]">{t.officeOutlineEmpty}</p>
        ) : (
          headings.map(h => {
            const isActive = h.pos === activeHeadingPos;
            return (
              <button
                key={h.pos}
                type="button"
                className={styles.outlineItem + (isActive ? " " + styles.outlineItemActive : "")}
                style={{ paddingLeft: `${8 + (h.level - 1) * 12}px` }}
                onClick={() => onSelect(h.pos)}
                title={h.name}
              >
                <span className="truncate">{h.name || `H${h.level}`}</span>
                {showPages && (
                  <span className="ml-auto shrink-0 pl-2 text-[10px] opacity-60">{h.page}</span>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
