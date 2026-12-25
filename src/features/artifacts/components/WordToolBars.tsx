"use client";

import DOMPurify from "dompurify";
import { Download, FileText, Globe, ListTree, Printer, Search } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { PageSetup } from "../word-source";
import type { WordHeadingItem } from "./WordOutlineSidebar";
import type { WordViewMode, WordZoomMode } from "./ArtifactWordRibbon";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export function cleanWordHtml(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "figure", "figcaption", "img", "sup", "sub", "p", "div", "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li", "strong", "em", "b", "i", "u", "s", "del", "a", "blockquote", "code", "pre",
      "span", "mark", "br", "hr", "table", "tbody", "thead", "tfoot", "tr", "td", "th", "col", "colgroup",
    ],
    ALLOWED_ATTR: [
      "data-office", "data-word-math", "data-latex", "data-word-callout", "data-word-toc",
      "data-word-footnote", "data-note", "data-word-image", "data-align", "data-width", "data-border",
      "data-type", "data-checked", "href", "src", "alt", "class", "style", "start",
      "colspan", "rowspan", "colwidth", "data-color", "data-page-break",
    ],
    ALLOW_DATA_ATTR: false,
  }).replace(/style="[^"]*(?:url\s*\(|@import)[^"]*"/gi, "");
}

export function WordSearchBar({
  locale,
  find,
  replace,
  matchCase,
  matches,
  onFindChange,
  onReplaceChange,
  onToggleMatchCase,
  onLocate,
}: {
  locale: Locale;
  find: string;
  replace: string;
  matchCase: boolean;
  matches: number | undefined;
  onFindChange: (v: string) => void;
  onReplaceChange: (v: string) => void;
  onToggleMatchCase: () => void;
  onLocate: (mode: "next" | "one" | "all") => void;
}) {
  const t = translations[locale];
  return (
    <ToolRow>
      <input
        autoFocus
        type="search"
        className={fieldStyle + " w-24 flex-1"}
        placeholder={t.studioSearch}
        value={find}
        onChange={e => onFindChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") onLocate("next");
        }}
      />
      <input
        className={fieldStyle + " w-24 flex-1"}
        placeholder={t.officeReplace}
        value={replace}
        onChange={e => onReplaceChange(e.target.value)}
      />
      <Tool title={t.officeMatchCase} aria-pressed={matchCase} onClick={onToggleMatchCase}>
        Aa
      </Tool>
      <span aria-live="polite">{matches}</span>
      <Tool title={t.studioNextItem} onClick={() => onLocate("next")}>{t.studioNextItem}</Tool>
      <Tool title={t.officeReplaceOne} onClick={() => onLocate("one")}>{t.officeReplaceOne}</Tool>
      <Tool title={t.officeReplaceAll} onClick={() => onLocate("all")}>{t.officeReplaceAll}</Tool>
    </ToolRow>
  );
}

export function WordZoneBar({
  locale,
  zone,
  page,
  onUpdatePage,
  onClose,
}: {
  locale: Locale;
  zone: "header" | "footer";
  page: PageSetup;
  onUpdatePage: (patch: Partial<PageSetup>) => void;
  onClose: () => void;
}) {
  const t = translations[locale];
  const zoneKeys =
    zone === "header"
      ? ([["header", t.officeLeft], ["headerCenter", t.officeCenter], ["headerRight", t.officeRight]] as const)
      : ([["footer", t.officeLeft], ["footerCenter", t.officeCenter], ["footerRight", t.officeRight]] as const);

  return (
    <ToolRow>
      <span className="font-semibold text-[var(--accent)]">
        {zone === "header" ? t.officeHeader : t.officeFooter}:
      </span>
      {zoneKeys.map(([key, placeholder], idx) => (
        <input
          key={key}
          autoFocus={idx === 0}
          placeholder={placeholder}
          className={fieldStyle + " flex-1"}
          value={(page[key] as string | undefined) ?? ""}
          onChange={e => onUpdatePage({ [key]: e.target.value || (idx === 0 ? "" : undefined) })}
        />
      ))}
      <Tool title={t.studioClose} onClick={onClose}>{t.studioClose}</Tool>
    </ToolRow>
  );
}

export function WordStatusBar({
  locale,
  search,
  showOutline,
  headings,
  viewMode,
  currentPage,
  pageCount,
  words,
  zoomMode,
  customZoom,
  busy,
  failed,
  onToggleSearch,
  onToggleOutline,
  onSelectHeading,
  onViewModeChange,
  onZoomChange,
  onPrint,
  onDownload,
}: {
  locale: Locale;
  search: boolean;
  showOutline: boolean;
  headings: WordHeadingItem[];
  viewMode: WordViewMode;
  currentPage: number;
  pageCount: number;
  words: number;
  zoomMode: WordZoomMode;
  customZoom: number;
  busy: boolean;
  failed: boolean;
  onToggleSearch: () => void;
  onToggleOutline: () => void;
  onSelectHeading: (pos: number) => void;
  onViewModeChange: (mode: WordViewMode) => void;
  onZoomChange: (mode: WordZoomMode, custom?: number) => void;
  onPrint: () => void;
  onDownload: () => void;
}) {
  const t = translations[locale];
  return (
    <ToolRow>
      <Tool title={t.studioSearch} aria-pressed={search} onClick={onToggleSearch}><Search /></Tool>
      <Tool title={t.studioOutline} aria-pressed={showOutline} onClick={onToggleOutline}><ListTree /></Tool>
      <select
        aria-label={t.studioOutline}
        className={fieldStyle + " max-w-32"}
        value=""
        onChange={e => onSelectHeading(+e.target.value)}
      >
        <option value="" disabled>{t.studioOutline}</option>
        {headings.map(h => <option key={h.pos} value={h.pos}>{h.name}</option>)}
      </select>
      <span className="text-[11px] text-[var(--text-secondary)]">
        {viewMode === "print" ? `${t.studioPage} ${currentPage}/${pageCount} · ` : ""}
        {words} {t.studioWords} · {Math.max(1, Math.ceil(words / 220))} {t.studioMinutes.toLowerCase()}
      </span>
      <div className="ml-auto flex items-center gap-1">
        <Tool title={t.officePrintLayout} aria-pressed={viewMode === "print"} onClick={() => onViewModeChange("print")}><FileText /></Tool>
        <Tool title={t.officeWebLayout} aria-pressed={viewMode === "web"} onClick={() => onViewModeChange("web")}><Globe /></Tool>
        <select
          aria-label={t.studioZoom}
          value={zoomMode === "custom" ? String(customZoom) : zoomMode}
          onChange={e => {
            const val = e.target.value;
            if (val === "fit-width" || val === "fit-page") onZoomChange(val);
            else onZoomChange("custom", +val);
          }}
          className={fieldStyle}
        >
          <option value="fit-width">{t.officeFitWidth}</option>
          <option value="fit-page">{t.officeFitPage}</option>
          {[60, 75, 90, 100, 125, 150, 200].map(z => <option key={z} value={String(z)}>{z}%</option>)}
        </select>
        <Tool title={t.officePrint} onClick={onPrint}><Printer />PDF</Tool>
        <Tool title="DOCX" disabled={busy} onClick={onDownload}><Download />DOCX</Tool>
      </div>
      {failed && <span role="alert">{t.studioDownloadError}</span>}
    </ToolRow>
  );
}
