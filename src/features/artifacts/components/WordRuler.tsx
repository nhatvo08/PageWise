"use client";

import type { Editor } from "@tiptap/core";
import { firstLineOptions, type PageMargins } from "../word-source";
import styles from "./word.module.css";

interface Props {
  editor: Editor;
  pageWidthMm: number;
  margins: PageMargins;
  zoom: number;
}

export function WordRuler({ editor, pageWidthMm, margins, zoom }: Props) {
  const active = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  const indentSteps = Number(active.indent) || 0;
  const firstLinePt = Number(active.firstLine) || 0;
  const indentMm = indentSteps * 18 * 0.3528;
  const firstLineMm = firstLinePt * 0.3528;

  const leftPct = (margins.left / pageWidthMm) * 100;
  const rightPct = (margins.right / pageWidthMm) * 100;
  const indentPct = ((margins.left + indentMm) / pageWidthMm) * 100;
  const firstLinePct = ((margins.left + indentMm + firstLineMm) / pageWidthMm) * 100;

  const cmCount = Math.floor(pageWidthMm / 10);

  function startDrag(kind: "indent" | "firstLine", e: React.MouseEvent) {
    e.preventDefault();
    const track = (e.currentTarget as HTMLElement).parentElement;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const scale = zoom / 100;
    const pxPerMm = (rect.width / scale) / pageWidthMm;
    const startX = e.clientX;
    const startVal = kind === "indent" ? indentSteps : firstLinePt;

    const onMove = (ev: MouseEvent) => {
      const deltaMm = (ev.clientX - startX) / (pxPerMm * scale);
      const deltaPt = deltaMm / 0.3528;
      if (kind === "indent") {
        const nextSteps = Math.max(0, Math.min(6, Math.round(startVal + deltaPt / 18)));
        editor
          .chain()
          .focus()
          .updateAttributes("paragraph", { indent: nextSteps })
          .updateAttributes("heading", { indent: nextSteps })
          .run();
      } else {
        const rawPt = Math.max(0, Math.min(36, startVal + deltaPt));
        let closest = firstLineOptions[0];
        for (const opt of firstLineOptions) {
          if (Math.abs(opt - rawPt) < Math.abs(closest - rawPt)) closest = opt;
        }
        editor
          .chain()
          .focus()
          .updateAttributes("paragraph", { firstLine: closest })
          .updateAttributes("heading", { firstLine: closest })
          .run();
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  return (
    <div
      className={styles.rulerWrap}
      style={{ zoom: zoom / 100, width: `min(100%, ${pageWidthMm}mm)` }}
      aria-hidden="true"
    >
      <div className={styles.rulerTrack}>
        <div className={styles.rulerMargin} style={{ left: 0, width: `${leftPct}%` }} />
        <div className={styles.rulerMargin} style={{ right: 0, width: `${rightPct}%` }} />
        {Array.from({ length: cmCount + 1 }, (_, cm) => {
          const left = ((cm * 10) / pageWidthMm) * 100;
          return (
            <span key={cm} className={styles.rulerTick} style={{ left: `${left}%` }}>
              {cm > 0 && cm < cmCount && <em>{cm}</em>}
            </span>
          );
        })}
        <button
          type="button"
          className={styles.rulerFirstLine}
          style={{ left: `${Math.min(96, Math.max(0, firstLinePct))}%` }}
          title="First-line indent"
          onMouseDown={e => startDrag("firstLine", e)}
        />
        <button
          type="button"
          className={styles.rulerIndent}
          style={{ left: `${Math.min(96, Math.max(0, indentPct))}%` }}
          title="Left indent"
          onMouseDown={e => startDrag("indent", e)}
        />
      </div>
    </div>
  );
}
