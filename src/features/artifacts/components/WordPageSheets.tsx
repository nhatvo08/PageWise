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

  return (
    <div className={styles.sheets} aria-hidden="true" style={{ gap: metrics.gap + "px" }}>
      {Array.from({ length: pageCount }, (_, i) => {
        const hideChrome = page.differentFirstPage && i === 0;
        const hasHeader = !hideChrome && !!(page.header || page.headerCenter || page.headerRight);
        const hasFooter = !hideChrome && !!(page.footer || page.footerCenter || page.footerRight || page.numbered);
        return (
          <div
            key={i}
            data-page-sheet={i + 1}
            className={styles.sheet + " shadow-md"}
            style={{
              height: metrics.pageHeight + "px",
              paddingLeft: metrics.marginLeft + "px",
              paddingRight: metrics.marginRight + "px",
            }}
          >
            {page.watermark?.trim() && (
              <div className={styles.watermark}>{page.watermark.trim()}</div>
            )}
            <header
              className={styles.sheetZone}
              style={{ height: Math.max(18, metrics.marginTop - 8) + "px" }}
              title={t.officeDoubleClickHeader}
              onDoubleClick={e => {
                e.stopPropagation();
                onEditZone("header");
              }}
            >
              {hasHeader && (
                <>
                  <span className={styles.zoneLeft}>{page.header}</span>
                  <span className={styles.zoneCenter}>{page.headerCenter ?? ""}</span>
                  <span className={styles.zoneRight}>{page.headerRight ?? ""}</span>
                </>
              )}
            </header>
            <footer
              className={styles.sheetZone}
              style={{ height: Math.max(18, metrics.marginBottom - 8) + "px" }}
              title={t.officeDoubleClickFooter}
              onDoubleClick={e => {
                e.stopPropagation();
                onEditZone("footer");
              }}
            >
              {hasFooter && (
                <>
                  <span className={styles.zoneLeft}>{page.footer}</span>
                  <span className={styles.zoneCenter}>{page.footerCenter ?? ""}</span>
                  <span className={styles.zoneRight}>
                    {page.footerRight ?? ""}
                    {page.numbered && (
                      <span className={page.footerRight ? "ml-2" : ""}>{pageNumLabel(i)}</span>
                    )}
                  </span>
                </>
              )}
            </footer>
          </div>
        );
      })}
    </div>
  );
}
