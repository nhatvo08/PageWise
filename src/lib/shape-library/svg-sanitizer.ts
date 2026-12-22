import type { ShapeColorMode } from "@/core/shapes";

export interface SanitizedSvgResult {
  viewBox: string;
  svgBody: string;
  colorMode: ShapeColorMode;
  width: number;
  height: number;
}

const DANGEROUS_TAGS_RE =
  /<(script|foreignObject|iframe|object|embed|audio|video|applet|form|input|textarea|button|meta|link|base|animate|animateTransform|animateMotion|set|handler)\b[^>]*>[\s\S]*?<\/\1>|<(script|foreignObject|iframe|object|embed|audio|video|applet|meta|link|base|animate|animateTransform|animateMotion|set|handler)\b[^>]*\/?>/gi;

const BLOAT_TAGS_RE =
  /<(metadata|sodipodi:namedview|inkscape:[^>\s]+|title|desc)\b[^>]*>[\s\S]*?<\/\1>|<(metadata|sodipodi:namedview|inkscape:[^>\s]+|title|desc)\b[^>]*\/?>/gi;

const EVENT_HANDLER_RE = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const UNSAFE_HREF_RE =
  /\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi;
const EDITOR_ATTR_RE =
  /\s+(?:inkscape|sodipodi|xmlns:(?:inkscape|sodipodi|dc|cc|rdf|osb|svg)):?[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*')/gi;

function parseNumericLength(val?: string): number | null {
  if (!val) return null;
  const m = /^([0-9]+(?:\.[0-9]+)?)\s*(px|mm|cm|in|pt|pc|%)?$/i.exec(val.trim());
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = (m[2] || "px").toLowerCase();
  if (unit === "%") return null;
  // Convert physical units to approximate px at 96dpi
  if (unit === "mm") return Number((num * 3.7795).toFixed(2));
  if (unit === "cm") return Number((num * 37.795).toFixed(2));
  if (unit === "in") return Number((num * 96).toFixed(2));
  if (unit === "pt") return Number((num * 1.3333).toFixed(2));
  if (unit === "pc") return Number((num * 16).toFixed(2));
  return num;
}

function extractSvgRootInfo(svgText: string): {
  viewBox: string;
  width: number;
  height: number;
  inner: string;
  rootFill?: string;
  rootStroke?: string;
} {
  const openMatch = /<svg\b([^>]*)>/i.exec(svgText);
  if (!openMatch) {
    return { viewBox: "0 0 100 100", width: 100, height: 100, inner: "" };
  }
  const attrs = openMatch[1] || "";
  const vbRaw = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.trim();
  const wAttr = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
  const hAttr = /\bheight\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
  const rootFill = /\bfill\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.trim();
  const rootStroke = /\bstroke\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.trim();

  let viewBox = "0 0 100 100";
  let width = parseNumericLength(wAttr) ?? 100;
  let height = parseNumericLength(hAttr) ?? 100;

  if (vbRaw) {
    const nums = vbRaw
      .split(/[\s,]+/)
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      viewBox = `${nums[0]} ${nums[1]} ${nums[2]} ${nums[3]}`;
      if (!wAttr) width = nums[2];
      if (!hAttr) height = nums[3];
    }
  } else {
    viewBox = `0 0 ${width} ${height}`;
  }

  const startIdx = openMatch.index + openMatch[0].length;
  const closeIdx = svgText.toLowerCase().lastIndexOf("</svg>");
  const inner = closeIdx > startIdx ? svgText.slice(startIdx, closeIdx) : svgText.slice(startIdx);

  return { viewBox, width, height, inner, rootFill, rootStroke };
}

function isNeutralMonoColor(raw: string): boolean {
  const c = raw.trim().toLowerCase();
  if (!c || c === "none" || c === "transparent" || c === "currentcolor" || c === "inherit") {
    return true;
  }
  return (
    c === "#000" ||
    c === "#000000" ||
    c === "black" ||
    c === "rgb(0,0,0)" ||
    c === "rgb(0, 0, 0)" ||
    c === "#111" ||
    c === "#111111" ||
    c === "#222" ||
    c === "#222222" ||
    c === "#333" ||
    c === "#333333" ||
    c === "#1f2937" ||
    c === "#0f172a"
  );
}

/**
 * Detect whether an SVG is a multi-color brand/hardware illustration (`preserve`)
 * or a monochrome icon that should adapt to Canvas Dark/Light theme (`tintable`).
 */
function detectColorMode(body: string, rootFill?: string, rootStroke?: string): ShapeColorMode {
  if (/<(linearGradient|radialGradient|image|filter)\b/i.test(body)) {
    return "preserve";
  }

  const colors = new Set<string>();
  const collect = (c?: string) => {
    if (!c) return;
    const norm = c.trim().toLowerCase();
    if (!norm || norm === "none" || norm === "transparent" || norm === "inherit") return;
    if (norm.startsWith("url(")) {
      colors.add("__gradient__");
      return;
    }
    colors.add(norm);
  };

  collect(rootFill);
  collect(rootStroke);

  const attrRe = /\b(?:fill|stroke)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(body)) !== null) collect(m[1]);

  const styleRe = /\b(?:fill|stroke)\s*:\s*([^;}"']+)/gi;
  while ((m = styleRe.exec(body)) !== null) collect(m[1]);

  if (colors.has("__gradient__")) return "preserve";

  const chromatic: string[] = [];
  for (const c of colors) {
    if (!isNeutralMonoColor(c)) chromatic.push(c);
  }
  if (chromatic.length > 0) return "preserve";
  return "tintable";
}

function normalizeTintableColors(body: string): string {
  return body
    .replace(
      /\b(fill|stroke)\s*=\s*(["'])(#000000|#000|black|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\))\2/gi,
      "$1=$2currentColor$2"
    )
    .replace(
      /\b(fill|stroke)\s*:\s*(#000000|#000|black|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\))(?=\s*[;}"'])/gi,
      "$1:currentColor"
    );
}

/**
 * Sanitize and optimize a raw SVG string into a safe, compact inner `svgBody`
 * suitable for PageWise Shape Pack v2 (`CanvasStencilSvg` + SVG/PNG/PDF/draw.io export).
 */
export function sanitizeAndOptimizeSvg(rawSvg: string): SanitizedSvgResult | null {
  if (!rawSvg || !/<svg\b/i.test(rawSvg)) return null;

  const cleanedRoot = rawSvg
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const { viewBox, width, height, inner, rootFill, rootStroke } = extractSvgRootInfo(cleanedRoot);
  if (!inner.trim()) return null;

  let body = inner
    .replace(DANGEROUS_TAGS_RE, "")
    .replace(BLOAT_TAGS_RE, "")
    .replace(EVENT_HANDLER_RE, "")
    .replace(UNSAFE_HREF_RE, "")
    .replace(EDITOR_ATTR_RE, "")
    .replace(/style\s*=\s*"[^"]*expression\s*\([^"]*"/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/>\s+</g, "><")
    .trim();

  if (!body) return null;

  // Must contain at least one renderable SVG element
  if (!/<(path|rect|circle|ellipse|polygon|polyline|line|g|text|use|image)\b/i.test(body)) {
    return null;
  }

  const colorMode = detectColorMode(body, rootFill, rootStroke);
  if (colorMode === "tintable") {
    body = normalizeTintableColors(body);
  }

  // If root <svg> carried explicit fill="none" or stroke, wrap in a <g> so stroke-only icons stay crisp
  const wrapAttrs: string[] = [];
  if (rootFill) {
    const f = colorMode === "tintable" && isNeutralMonoColor(rootFill) && rootFill !== "none"
      ? "currentColor"
      : rootFill;
    wrapAttrs.push(`fill="${f}"`);
  }
  if (rootStroke) {
    const s = colorMode === "tintable" && isNeutralMonoColor(rootStroke) && rootStroke !== "none"
      ? "currentColor"
      : rootStroke;
    wrapAttrs.push(`stroke="${s}"`);
  }
  if (wrapAttrs.length > 0) {
    body = `<g ${wrapAttrs.join(" ")}>${body}</g>`;
  }

  return {
    viewBox,
    svgBody: body,
    colorMode,
    width: Math.max(16, Math.min(480, Math.round(width))),
    height: Math.max(16, Math.min(480, Math.round(height))),
  };
}
