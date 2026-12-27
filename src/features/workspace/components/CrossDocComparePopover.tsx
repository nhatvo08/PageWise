"use client";

import { useState } from "react";
import { BookOpenCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type { RelatedConceptHit } from "@/features/courses";

interface Props { documentId: string; text: string; unit: number; above: boolean }

export function CrossDocComparePopover({ documentId, text, unit, above }: Props) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<RelatedConceptHit[]>();
  const [error, setError] = useState(false);
  async function toggle() {
    setOpen(!open);
    if (open || hits) return;
    setError(false);
    try {
      const q = text.trim().slice(0, 500);
      const result = await apiFetch<{ related: RelatedConceptHit[] }>(
        `/api/documents/${encodeURIComponent(documentId)}/related?q=${encodeURIComponent(q)}&limit=3`
      );
      setHits(result.related.filter(hit => hit.documentId !== documentId).slice(0, 3));
    } catch { setError(true); }
  }
  function rememberUnit() {
    const current = new URL(location.href);
    current.searchParams.set("unit", String(unit));
    history.replaceState(history.state, "", current);
  }
  return (
    <>
      <button type="button" aria-label={t("compareDocs")} title={t("compareDocs")} aria-expanded={open}
        data-testid="compare-docs" onClick={toggle} className="p-1.5 text-accent hover:bg-bg-secondary rounded-md">
        <BookOpenCheck size={16} />
      </button>
      {open && <section aria-live="polite"
        className={"absolute left-0 w-full rounded-xl border border-border-subtle bg-bg-elevated shadow-xl p-3 text-xs max-h-[35dvh] overflow-y-auto " +
          (above ? "bottom-full mb-1" : "top-full mt-1")}>
        <h3 className="font-semibold">{t("compareDocs")}</h3>
        {error ? t("compareError") : !hits ? t("compareWait") : !hits.length && t("compareNone")}
        {hits?.map((hit, i) => (
          <a key={i} onClick={rememberUnit} className="block py-2 hover:bg-bg-secondary"
            href={"/reader/" + encodeURIComponent(hit.documentId) + "?unit=" + hit.unitIndex}>
            <strong className="block text-accent">{hit.documentTitle} · {hit.unitLabel || "#" + hit.unitIndex}</strong>
            <span className="line-clamp-3">{hit.snippet}</span>
          </a>
        ))}
      </section>}
    </>
  );
}
