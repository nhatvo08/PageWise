"use client";

import { translations, type Locale } from "@/lib/i18n/translations";
import type { WordPageMetrics } from "../word-pagination";
import type { PageSetup } from "../word-source";
import styles from "./word.module.css";

interface Props {
  pageCount: number;
  page: PageSetup;
  metrics: WordPageMetrics;
  locale: Locale;
  onEditZone: (zone: "header" | "footer") => void;
}

export function WordPageSheets({ pageCount, page, metrics, locale, onEditZone }: Props) {
  const t = translations[locale];
  const pageNumLabel = (i: number) =>
    page.numberFormat === "page-of-total" ? `${i + 1} / ${pageCount}` : `${i + 1}`;
  const stride = metrics.pageHeight + metrics.gap;

  return (
    <>
      {/* Background paper sheets + watermark (z-index: 0, behind text) */}
      <div className={styles.sheets} aria-hidden="true" style={{ gap: metrics.gap + "px" }}>
        {Array.from({ length: pageCount }, (_, i) => (
          <div
            key={i}
            data-page-sheet={i + 1}
            className={styles.sheet + " shadow-md"}
            style={{ height: metrics.pageHeight + "px" }}
          >
            {page.watermark?.trim() && (
              <div className={styles.watermark}>{page.watermark.trim()}</div>
            )}
          </div>
        ))}
      </div>

      {/* Foreground margin & page-gap chrome overlay (z-index: 4, above .paper)
          Masks any continuous block borders/backgrounds (e.g. <pre>, <table>, <blockquote>)
          so nothing can visually bleed across page margins, headers, footers, or page gaps. */}
      <div className={styles.sheetChromeOverlay} aria-hidden="true">
        {Array.from({ length: pageCount }, (_, i) => {
          const topY = i * stride;
          const hideChrome = page.differentFirstPage && i === 0;
          const hasHeader = !hideChrome && !!(page.header || page.headerCenter || page.headerRight);
          const hasFooter = !hideChrome && !!(page.footer || page.footerCenter || page.footerRight || page.numbered);
          return (
            <div key={i}>
              <header
                className={styles.sheetZoneMask + " " + styles.sheetHeaderMask}
                style={{
                  top: topY + "px",
                  height: metrics.marginTop + "px",
                  paddingLeft: metrics.marginLeft + "px",
                  paddingRight: metrics.marginRight + "px",
                }}
                title={t.officeDoubleClickHeader}
                onDoubleClick={e => {
                  e.stopPropagation();
                  onEditZone("header");
                }}
              >
                {hasHeader && (
                  <div className={styles.sheetZoneInner}>
                    <span className={styles.zoneLeft}>{page.header}</span>
                    <span className={styles.zoneCenter}>{page.headerCenter ?? ""}</span>
                    <span className={styles.zoneRight}>{page.headerRight ?? ""}</span>
                  </div>
                )}
              </header>

              <footer
                className={styles.sheetZoneMask + " " + styles.sheetFooterMask}
                style={{
                  top: topY + metrics.pageHeight - metrics.marginBottom + "px",
                  height: metrics.marginBottom + "px",
                  paddingLeft: metrics.marginLeft + "px",
                  paddingRight: metrics.marginRight + "px",
                }}
                title={t.officeDoubleClickFooter}
                onDoubleClick={e => {
                  e.stopPropagation();
                  onEditZone("footer");
                }}
              >
                {hasFooter && (
                  <div className={styles.sheetZoneInner}>
                    <span className={styles.zoneLeft}>{page.footer}</span>
                    <span className={styles.zoneCenter}>{page.footerCenter ?? ""}</span>
                    <span className={styles.zoneRight}>
                      {page.footerRight ?? ""}
                      {page.numbered && (
                        <span className={page.footerRight ? "ml-2" : ""}>{pageNumLabel(i)}</span>
                      )}
                    </span>
                  </div>
                )}
              </footer>

              {i < pageCount - 1 && (
                <div
                  className={styles.sheetGapMask}
                  style={{
                    top: topY + metrics.pageHeight + "px",
                    height: metrics.gap + "px",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
