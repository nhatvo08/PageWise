"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { ExternalLink, PanelRight, Maximize2, Minimize2, Minus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { DocumentViewer } from "@/components/viewer/DocumentViewer";
import { buildDocumentUnits } from "@/lib/learning/units";
import { apiFetch } from "@/shared/api/http-client";
import { fetchBookmarksApi, createBookmarkApi, updateBookmarkApi, deleteBookmarkApi } from "@/features/bookmarks";
import type { DocumentDetail, BookmarkItem, HighlightItem, NavigationRequest } from "@/contracts";
import type { CourseDetail, CrossDocCitation } from "../schemas";
import type { Stage } from "./useNotebookStage";
import { SourceGuideViewer, type SourceInspectionTarget } from "./SourceGuideViewer";
import { FlashcardDialog } from "./FlashcardDialog";

interface Props {
  stage: Stage;
  course: CourseDetail;
  ask: (s: string, id: string) => void;
  pin: (p: { title: string; contentMarkdown: string; citations: CrossDocCitation[] }) => Promise<void>;
}
type Data = { doc: DocumentDetail; bookmarks: BookmarkItem[]; highlights: HighlightItem[] };
export function CourseDocumentStage(props: Props) {
  const { stage, course } = props,
    { t } = useApp();
  const [focus, expand] = useState(false),
    [guide, show] = useState(false);
  const tabBar = useRef<HTMLElement>(null);
  useEffect(() => {
    tabBar.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [stage.active]);
  const cache = useRef(new Map<string, Data>());
  const active = stage.active;
  const location = stage.tabs.find((v) => v.documentId === active?.documentId) || active;
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  if (!active) return null;
  const render = (target: SourceInspectionTarget) => (
    <StageDocument
      key={target.documentId}
      {...props}
      cache={cache.current}
      target={target}
      ask={(s, id) => {
        expand(false);
        props.ask(s, id);
      }}
    />
  );
  return (
    <section className={"flex h-full min-w-0 flex-col bg-[var(--bg-elevated)] " + (focus ? "fixed inset-0 z-50" : "relative")}>
      <header className="flex items-center gap-2 border-b border-[var(--border-subtle)] p-2 text-xs">
        <nav ref={tabBar} className="flex min-w-0 flex-1 gap-1 overflow-auto">
          {stage.tabs.map((tab) => (
            <div
              key={tab.documentId}
              aria-current={tab.documentId === active.documentId ? "page" : undefined}
              className={
                "flex shrink-0 gap-2 rounded-lg p-2 " +
                (active.documentId === tab.documentId ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--bg-secondary)]")
              }
            >
              <button className="max-w-36 truncate" onClick={() => stage.open(tab)}>
                {course.documents.find((d) => d.id === tab.documentId)?.title}
              </button>
              <button aria-label={t("nbClosePanel")} onClick={() => stage.close(tab.documentId)}>
                ×
              </button>
            </div>
          ))}
        </nav>
        {stage.tabs.length > 1 && (
          <button
            title={t("nbCompareTwo")}
            onClick={() => stage.open(active, stage.compare ? undefined : stage.tabs.find((x) => x.documentId !== active.documentId))}
          >
            ◫
          </button>
        )}
        <button title={t("nbSourceGuideTitle")} onClick={() => show(!guide)}>
          <PanelRight size={16} />
        </button>
        <a title={t("nbOpenInReader")} target="_blank" href={"/reader/" + active.documentId + "?unit=" + (location?.unitIndex || 1)}>
          <ExternalLink size={16} />
        </a>
        <button title={t("nbFocusView")} onClick={() => expand(!focus)}>
          {focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button
          title="Ctrl + \\"
          onClick={() => {
            expand(false);
            stage.hide(true);
          }}
        >
          <Minus size={16} />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 divide-x divide-[var(--border-subtle)]">
        {render(active)}
        {stage.compare && render(stage.compare)}
      </div>
      {guide && (
        <aside className="absolute inset-y-0 right-0 z-30 w-[min(100%,24rem)] bg-[var(--bg-elevated)] shadow-xl">
          <SourceGuideViewer
            courseId={course.id}
            target={location || active}
            onBack={() => show(false)}
            onAskQuestion={(s) => {
              expand(false);
              props.ask(s, active.documentId);
            }}
          />
        </aside>
      )}
    </section>
  );
}
function StageDocument({
  cache,
  target,
  ask,
  pin,
  course,
  stage,
}: Props & { cache: Map<string, Data>; target: SourceInspectionTarget }) {
  const { locale, t } = useApp();
  const id = target.documentId;
  const [data, set] = useState(cache.get(id)),
    [error, report] = useState(""),
    [rev, reload] = useState(0);
  const [card, edit] = useState<{ front: string; back: string; unit: number } | null>(null);
  const [unit, change] = useState(target.unitIndex || 1),
    [nav, jump] = useState<NavigationRequest | null>(null);
  const units = useMemo(() => (data ? buildDocumentUnits(data.doc, locale) : []), [data, locale]);
  useEffect(() => {
    let live = true;
    const reset = () => {
      cache.delete(id);
      reload((x) => x + 1);
    };
    window.addEventListener("pw-indexed", reset);
    if (!cache.has(id))
      Promise.all([
        apiFetch<{ document: DocumentDetail }>("/api/documents/" + id),
        fetchBookmarksApi(id),
        apiFetch<{ highlights: HighlightItem[] }>("/api/highlights?documentId=" + id),
      ])
        .then(([d, bookmarks, h]) => {
          if (!live) return;
          const entry = { doc: d.document, bookmarks, highlights: h.highlights };
          if (cache.size >= 5) cache.delete(cache.keys().next().value!);
          cache.set(id, entry);
          set(entry);
        })
        .catch((e) => {
          if (live) report(String(e));
        });
    return () => {
      live = false;
      window.removeEventListener("pw-indexed", reset);
    };
  }, [id, cache, rev]);
  useEffect(() => {
    if (data) cache.set(id, data);
  }, [cache, data, id]);
  const total = data?.doc.totalUnits;
  const remember = stage.remember;
  useEffect(() => {
    if (total) remember(id, unit);
  }, [id, total, unit, remember]);
  useEffect(() => {
    if (total) {
      const n = Math.max(1, Math.min(total, target.unitIndex || 1));
      change(n);
      jump({ unitIndex: n, snippet: target.query, nonce: Date.now() });
    }
  }, [target, total]);
  useEffect(() => {
    if (!total || unit > total) return;
    const timer = setTimeout(() => {
      void apiFetch("/api/documents/" + id, { method: "PATCH", body: { currentUnit: unit } }).catch(() => undefined);
    }, 1200);
    return () => clearTimeout(timer);
  }, [id, unit, total]);
  if (!data) return <p className="p-4 text-xs">{error || t("nbLoadingNow")}</p>;
  const { doc, bookmarks, highlights } = data;
  function note(text: string, n: number) {
    const citation = {
      index: 1,
      documentId: id,
      documentTitle: doc.title,
      unitIndex: n,
      unitLabel: units[n - 1]?.shortLabel || "",
      heading: "",
      snippet: text.slice(0, 150),
    };
    void pin({ title: doc.title.slice(0, 190), contentMarkdown: text + " [1]", citations: [citation] })
      .then(() => report(t("nbNoteSaved")))
      .catch((e) => report(String(e)));
  }
  return (
    <div className="relative min-w-0 flex-1">
      <DocumentViewer
        compactMode
        document={doc}
        units={units}
        currentUnit={unit}
        navigationRequest={nav}
        highlights={highlights}
        bookmarks={bookmarks}
        canGoBack={unit > 1}
        canGoForward={unit < doc.totalUnits}
        backTarget={null}
        forwardTarget={null}
        onGoBack={() => navigate(unit - 1)}
        onGoForward={() => navigate(unit + 1)}
        onUnitChange={change}
        onNavigate={navigate}
        onAskTutor={(s) => ask(s, id)}
        onQuickAiAction={(s, a) =>
          a === "flashcard"
            ? edit({ front: "", back: s.text, unit: s.unitIndex })
            : ask((a === "ask" ? "" : "/" + a + " ") + s.text, id)
        }
        onCreateFlashcardFromText={(front, back, n) => edit({ front, back, unit: n })}
        onCreateHighlight={async (s, color, openNote) => {
          try {
            const { highlight } = await apiFetch<{ highlight: HighlightItem }>("/api/highlights", {
              method: "POST",
              body: {
                documentId: id,
                color,
                selectedText: s.text,
                unitIndex: s.unitIndex,
                unitLabel: s.unitLabel,
                locatorJson: JSON.stringify(s.locator || {}),
              },
            });
            set({ ...data, highlights: [highlight, ...highlights] });
            if (openNote) note(s.text, s.unitIndex);
          } catch (e) {
            report(String(e));
          }
        }}
        onQuickNoteForUnit={(n) => note(units[n - 1]?.displayLabel || doc.title, n)}
        onCreateBookmark={async (p) => {
          const b = await createBookmarkApi({ note: "", ...p, documentId: id });
          set({ ...data, bookmarks: [b, ...bookmarks] });
          return b;
        }}
        onUpdateBookmark={async (k, p) => {
          const b = await updateBookmarkApi(k, p);
          set({ ...data, bookmarks: bookmarks.map((v) => (v.id === k ? b : v)) });
          return b;
        }}
        onDeleteBookmark={async (k) => {
          await deleteBookmarkApi(k);
          set({ ...data, bookmarks: bookmarks.filter((b) => b.id !== k) });
        }}
      />
      {card && (
        <FlashcardDialog
          courseId={course.id}
          docId={id}
          unit={card.unit}
          front={card.front}
          back={card.back}
          close={() => edit(null)}
          saved={() => {
            report(t("nbCardSaved"));
            stage.updated([]);
          }}
        />
      )}
      {error && (
        <button className="absolute bottom-3 left-3 rounded bg-[var(--bg-secondary)] p-3 text-xs" onClick={() => report("")}>
          {error} ×
        </button>
      )}
    </div>
  );
  function navigate(n: number, snippet?: string, options?: { highlightId?: string; matchOccurrenceIndex?: number }) {
    const unitIndex = Math.min(doc.totalUnits, Math.max(1, n));
    change(unitIndex);
    jump({ unitIndex, snippet, nonce: Date.now(), ...options });
  }
}
