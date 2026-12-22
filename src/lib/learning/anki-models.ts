import type { ImageOcclusionData } from "@/contracts";

export interface ApkgFlashcardInput {
  id: string;
  front: string;
  back: string;
  cardType: string;
  occlusionJson?: string | null;
  unitLabel?: string;
}

export const MODEL_BASIC_ID = 1710000000001;
export const MODEL_CLOZE_ID = 1710000000002;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Converts lightweight Markdown & KaTeX delimiters (`$...$`, `$$...$$`) into
 * clean Anki-compatible HTML + Anki MathJax (`\(...\)`, `\[...\]`).
 */
export function formatTextForAnkiHtml(raw: string): string {
  const mathTokens: string[] = [];
  let text = raw.replace(/\r\n/g, "\n").trim();

  // Protect display math $$...$$ -> \[...\]
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    const idx = mathTokens.length;
    mathTokens.push(`\\[${escapeHtml(inner.trim())}\\]`);
    return `@@PW_MATH_${idx}@@`;
  });

  // Protect inline math $...$ -> \(...\)
  text = text.replace(
    /(?<!\\)\$([^$\n]+?)\$/g,
    (_m, inner: string) => {
      const idx = mathTokens.length;
      mathTokens.push(`\\(${escapeHtml(inner.trim())}\\)`);
      return `@@PW_MATH_${idx}@@`;
    }
  );

  // Strip PageWise internal unit links [[unit:N|Label]] -> [Label]
  text = text.replace(/\[\[unit:(\d+)\|([^\]]+)\]\]/g, "[$2]");

  let html = escapeHtml(text);
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  html = html.replace(/\*([^*\n]+)\*/g, "<i>$1</i>");
  html = html.replace(/\n/g, "<br>");

  for (let i = 0; i < mathTokens.length; i++) {
    html = html.replace(`@@PW_MATH_${i}@@`, () => mathTokens[i]);
  }
  return html;
}

export function buildOcclusionHtml(
  data: ImageOcclusionData,
  mediaFileName: string,
  flipped: boolean,
  captionHtml: string
): string {
  const boxes = data.masks
    .map((m, idx) => {
      const isTarget = m.id === data.activeMaskId;
      const hideOther =
        !isTarget && !flipped && data.hideMode === "hide_all_guess_one";
      if (!isTarget && !hideOther && !flipped) return "";

      const left = (m.x * 100).toFixed(3);
      const top = (m.y * 100).toFixed(3);
      const width = (m.w * 100).toFixed(3);
      const height = (m.h * 100).toFixed(3);

      let style = `position:absolute;left:${left}%;top:${top}%;width:${width}%;height:${height}%;box-sizing:border-box;border-radius:3px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;`;
      let inner = "";
      if (isTarget && !flipped) {
        style += "background:rgba(234,88,12,0.95);border:2px solid #ffffff;color:#ffffff;";
        inner = "?";
      } else if (isTarget && flipped) {
        style += "background:rgba(34,197,94,0.16);border:2px solid #16a34a;";
      } else if (hideOther) {
        style += "background:rgba(51,65,85,0.92);border:1px solid #94a3b8;color:#e2e8f0;";
        inner = String(idx + 1);
      } else {
        style += "border:1px solid rgba(100,116,139,0.4);";
      }
      return `<div style="${style}">${inner}</div>`;
    })
    .join("");

  return `<div class="pw-occ-wrap"><img src="${escapeHtml(mediaFileName)}" />${boxes}</div>${captionHtml ? `<div class="pw-occ-caption">${captionHtml}</div>` : ""}`;
}

export function buildAnkiModels(nowSec: number, deckId: number) {
  const css = `.card { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 18px; text-align: left; color: #1e293b; background-color: #ffffff; line-height: 1.55; padding: 12px; }
.nightMode .card { color: #f1f5f9; background-color: #0f172a; }
.pw-occ-wrap { position: relative; display: inline-block; max-width: 100%; overflow: hidden; border-radius: 8px; }
.pw-occ-wrap img { display: block; max-width: 100%; height: auto; }
.pw-occ-caption { margin-top: 8px; font-size: 14px; opacity: 0.85; }
code { background: rgba(148,163,184,0.2); padding: 1px 4px; border-radius: 4px; font-size: 0.9em; }`;

  return {
    [String(MODEL_BASIC_ID)]: {
      id: MODEL_BASIC_ID,
      name: "PageWise Basic",
      type: 0,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: deckId,
      tmpls: [
        {
          name: "Card 1",
          ord: 0,
          qfmt: "{{Front}}",
          afmt: '{{FrontSide}}<hr id="answer">{{Back}}',
          bqfmt: "",
          bafmt: "",
          did: null,
          bfont: "",
          bsize: 0,
        },
      ],
      flds: [
        { name: "Front", ord: 0, sticky: false, rtl: false, font: "Arial", size: 18, media: [] },
        { name: "Back", ord: 1, sticky: false, rtl: false, font: "Arial", size: 18, media: [] },
      ],
      css,
      latexPre: "",
      latexPost: "",
      latexsvg: false,
      req: [[0, "all", [0]]],
    },
    [String(MODEL_CLOZE_ID)]: {
      id: MODEL_CLOZE_ID,
      name: "PageWise Cloze",
      type: 1,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: deckId,
      tmpls: [
        {
          name: "Cloze",
          ord: 0,
          qfmt: "{{cloze:Text}}",
          afmt: "{{cloze:Text}}<br><br>{{Extra}}",
          bqfmt: "",
          bafmt: "",
          did: null,
          bfont: "",
          bsize: 0,
        },
      ],
      flds: [
        { name: "Text", ord: 0, sticky: false, rtl: false, font: "Arial", size: 18, media: [] },
        { name: "Extra", ord: 1, sticky: false, rtl: false, font: "Arial", size: 16, media: [] },
      ],
      css,
      latexPre: "",
      latexPost: "",
      latexsvg: false,
      req: [[0, "all", [0]]],
    },
  };
}
