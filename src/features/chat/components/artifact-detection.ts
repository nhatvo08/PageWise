"use client";

export interface DetectedArtifact {
  id: string;
  language: "html" | "svg" | "csv" | "json";
  code: string;
}

export interface CanvasArtifact {
  id: string;
  title: string;
  language: "html" | "svg" | "mermaid" | "csv" | "json" | "code";
  codeLang: string;
  code: string;
}

export function detectCanvasArtifactsInMarkdown(
  content: string,
  idPrefix = "art"
): CanvasArtifact[] {
  const out: CanvasArtifact[] = [];
  const re = /```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = re.exec(content)) !== null) {
    const rawLang = (m[1] || "").trim().toLowerCase();
    const code = m[2].trim();
    if (!code) continue;

    if (rawLang === "html" && code.length >= 40) {
      const titleMatch = /<title>([^<]+)<\/title>/i.exec(code);
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: titleMatch?.[1]?.trim() || "HTML Preview",
        language: "html",
        codeLang: "html",
        code,
      });
    } else if (rawLang === "svg" && code.includes("<svg")) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "SVG Graphic",
        language: "svg",
        codeLang: "svg",
        code,
      });
    } else if (rawLang === "mermaid" && code.length >= 15) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "Mermaid Diagram",
        language: "mermaid",
        codeLang: "mermaid",
        code,
      });
    } else if (rawLang === "csv" && code.split("\n").length >= 2) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "CSV Table",
        language: "csv",
        codeLang: "csv",
        code,
      });
    } else if (rawLang === "json" && code.length >= 40) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "JSON Data",
        language: "json",
        codeLang: "json",
        code,
      });
    } else if (
      rawLang &&
      rawLang !== "text" &&
      rawLang !== "txt" &&
      code.split("\n").length >= 12
    ) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: `${rawLang.toUpperCase()} Snippet`,
        language: "code",
        codeLang: rawLang,
        code,
      });
    }
    if (out.length >= 8) break;
  }
  return out;
}

export function detectArtifactsInMarkdown(content: string): DetectedArtifact[] {
  const out: DetectedArtifact[] = [];
  const re = /```(html|svg|csv|json)\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = re.exec(content)) !== null) {
    const lang = m[1].toLowerCase() as DetectedArtifact["language"];
    const code = m[2].trim();
    if (!code) continue;
    // Only promote substantial HTML/SVG/CSV/JSON blocks to interactive artifacts
    if (lang === "html" && code.length < 40) continue;
    if (lang === "svg" && !code.includes("<svg")) continue;
    if (lang === "csv" && code.split("\n").length < 2) continue;
    if (lang === "json" && code.length < 40) continue;
    out.push({ id: `art-${idx++}`, language: lang, code });
    if (out.length >= 3) break;
  }
  return out;
}

export function buildSandboxedHtmlDoc(
  artifact: Pick<DetectedArtifact, "language" | "code">
): string {
  const csp =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;\">";
  if (artifact.language === "svg") {
    return `<!doctype html><html><head>${csp}<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;font-family:system-ui,sans-serif;}svg{max-width:100%;height:auto;}</style></head><body>${artifact.code}</body></html>`;
  }
  if (/<html[\s>]/i.test(artifact.code)) {
    if (/<head(?:\s[^>]*)?>/i.test(artifact.code)) {
      return artifact.code.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}${csp}`);
    }
    return artifact.code.replace(
      /<html(?:\s[^>]*)?>/i,
      (m) => `${m}<head>${csp}</head>`
    );
  }
  return `<!doctype html><html><head>${csp}<style>body{margin:12px;font-family:system-ui,sans-serif;color:#111;background:#fff;}</style></head><body>${artifact.code}</body></html>`;
}

export function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && csv[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) {
        rows.push(row);
        if (rows.length >= 50) return rows;
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0) && rows.length < 50) {
      rows.push(row);
    }
  }

  return rows;
}
