/**
 * Draw.io-style adaptive color engine: converts hardcoded hex colors between
 * Light and Dark modes by inverting lightness in HSL space while preserving Hue,
 * so imported `.drawio` diagrams remain crisp and harmonious in Dark Mode.
 */

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim();
  if (!clean.startsWith("#")) return null;
  const raw = clean.slice(1);
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (full.length !== 6) return null;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return [r / 255, g / 255, b / 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3), hue2rgb(h), hue2rgb(h - 1 / 3)];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Adapt a single hex color for Dark Mode while preserving hue.
 * CSS variables (`var(--...)`), `transparent`, and `none` are returned untouched.
 */
export function adaptColorForTheme(
  color: string | undefined,
  isDark: boolean,
  role: "fill" | "stroke" | "text" = "fill"
): string | undefined {
  if (!color || !isDark) return color;
  if (color === "transparent" || color === "none" || color.startsWith("var(")) {
    return color;
  }
  const rgb = parseHexRgb(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  let nextL = l;
  let nextS = s;

  if (role === "fill") {
    // Only invert bright pastel/white fills down into comfortable dark surfaces
    if (l > 0.72) {
      nextL = Math.max(0.14, Math.min(0.28, 1.04 - l));
      nextS = s * 0.55;
    }
  } else if (role === "text") {
    // Invert dark ink to readable light ink
    if (l < 0.35) {
      nextL = Math.max(0.82, Math.min(0.95, 1.0 - l));
    }
  } else {
    // Lift very dark borders so they remain visible on dark canvas
    if (l < 0.32) {
      nextL = Math.max(0.55, Math.min(0.75, 0.9 - l));
    }
  }

  const [nr, ng, nb] = hslToRgb(h, nextS, nextL);
  return toHex(nr, ng, nb);
}
