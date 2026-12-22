import type { JsonCanvasData } from "@/contracts";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generate a self-contained interactive HTML Viewer for a diagram
 * (pan/zoom, page switcher, dark/light toggle, and embedded JSON Canvas source).
 */
export function buildInteractiveHtmlViewer(
  title: string,
  pageSvgs: Array<{ id: string; title: string; svg: string }>,
  rawData: JsonCanvasData
): string {
  const safeTitle = escHtml(title || "PageWise Diagram");
  const pagesJson = JSON.stringify(pageSvgs).replace(/</g, "\\u003c");
  const rawJson = JSON.stringify(rawData).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;height:100vh;display:flex;flex-direction:column;overflow:hidden}
  body.dark{background:#0b0d11;color:#f2f4f8}
  header{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;border-bottom:1px solid #cbd5e1;background:#fff}
  body.dark header{background:#141821;border-color:#1c2230}
  main{flex:1;position:relative;overflow:hidden;cursor:grab}
  main:active{cursor:grabbing}
  #stage{position:absolute;left:0;top:0;transform-origin:0 0}
  footer{height:38px;display:flex;align-items:center;gap:6px;padding:0 12px;border-top:1px solid #cbd5e1;background:#fff;overflow-x:auto}
  body.dark footer{background:#141821;border-color:#1c2230}
  button{border:1px solid #cbd5e1;background:transparent;color:inherit;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer}
  button.active{background:#2563eb;color:#fff;border-color:#2563eb}
</style>
</head>
<body>
<header>
  <strong>${safeTitle}</strong>
  <div style="display:flex;gap:6px">
    <button id="zOut">-</button>
    <button id="zReset">100%</button>
    <button id="zIn">+</button>
    <button id="fit">Fit</button>
    <button id="theme">Dark</button>
  </div>
</header>
<main id="viewport"><div id="stage"></div></main>
<footer id="tabs"></footer>
<script type="application/json" id="pagewise-canvas-data">${rawJson}</script>
<script>
const pages = ${pagesJson};
let active = 0, x = 40, y = 40, z = 1, drag = null;
const stage = document.getElementById('stage');
const vp = document.getElementById('viewport');
const tabs = document.getElementById('tabs');
const apply = () => { stage.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + z + ')'; document.getElementById('zReset').textContent = Math.round(z*100)+'%'; };
const render = () => {
  stage.innerHTML = pages[active] ? pages[active].svg : '';
  tabs.innerHTML = '';
  pages.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    if (i === active) b.className = 'active';
    b.textContent = p.title || ('Page ' + (i + 1));
    b.onclick = () => { active = i; render(); };
    tabs.appendChild(b);
  });
};
const fitToViewport = () => {
  const svg = stage.querySelector('svg');
  if (!svg) { z = 1; x = 40; y = 40; apply(); return; }
  const r = vp.getBoundingClientRect();
  const vb = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width > 0
    ? { w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height }
    : { w: Number(svg.getAttribute('width')) || 800, h: Number(svg.getAttribute('height')) || 600 };
  const pad = 40;
  z = Math.max(0.15, Math.min(2, Math.min((r.width - pad * 2) / Math.max(1, vb.w), (r.height - pad * 2) / Math.max(1, vb.h))));
  x = Math.round((r.width - vb.w * z) / 2);
  y = Math.round((r.height - vb.h * z) / 2);
  apply();
};
vp.onpointerdown = e => { drag = { sx: e.clientX, sy: e.clientY, ox: x, oy: y }; };
window.onpointermove = e => { if (!drag) return; x = drag.ox + e.clientX - drag.sx; y = drag.oy + e.clientY - drag.sy; apply(); };
window.onpointerup = () => { drag = null; };
vp.onwheel = e => {
  e.preventDefault();
  const r = vp.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  const f = e.deltaY < 0 ? 1.1 : 0.9;
  const nz = Math.max(0.15, Math.min(4, z * f));
  const wx = (sx - x) / z, wy = (sy - y) / z;
  z = nz; x = sx - wx * z; y = sy - wy * z;
  apply();
};
document.getElementById('zIn').onclick = () => { z = Math.min(4, z * 1.2); apply(); };
document.getElementById('zOut').onclick = () => { z = Math.max(0.15, z / 1.2); apply(); };
document.getElementById('zReset').onclick = () => { z = 1; x = 40; y = 40; apply(); };
document.getElementById('fit').onclick = fitToViewport;
const themeBtn = document.getElementById('theme');
themeBtn.onclick = () => {
  const isDark = document.body.classList.toggle('dark');
  themeBtn.textContent = isDark ? 'Light' : 'Dark';
};
render(); fitToViewport();
</script>
</body>
</html>`;
}

/**
 * Embed the original draw.io / JSON Canvas source payload inside an SVG string
 * so the exported `.drawio.svg` stays 100% lossless & re-editable.
 */
export function embedMetadataInSvg(svg: string, rawData: JsonCanvasData): string {
  const safeJson = JSON.stringify(rawData).replace(/]]>/g, "]]]]><![CDATA[>");
  const meta = `<metadata id="pagewise-canvas-source"><![CDATA[${safeJson}]]></metadata>`;
  return svg.replace(/(<svg[^>]*>)/, `$1\n${meta}`);
}

/**
 * Extract the lossless JSON Canvas payload previously embedded via `embedMetadataInSvg`.
 */
export function extractMetadataFromSvg(svg: string): JsonCanvasData | null {
  const re =
    /<metadata\s+[^>]*id=["']pagewise-canvas-source["'][^>]*>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/metadata>/i;
  const m = re.exec(svg);
  if (!m) return null;
  try {
    const restored = m[1].replace(/]]]]><!\[CDATA\[>/g, "]]>");
    const parsed = JSON.parse(restored) as JsonCanvasData;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
