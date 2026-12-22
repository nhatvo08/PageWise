/**
 * Client-safe HTML and SVG defense-in-depth sanitizers.
 *
 * Used before every `dangerouslySetInnerHTML` sink (HTML document sections,
 * Mermaid SVGs, and custom Canvas stencil SVGs) so untrusted or legacy stored
 * markup can never execute scripts or trigger event-handler XSS.
 */

const DANGEROUS_HTML_TAGS_RE =
  /<\s*(script|iframe|object|embed|applet|base|meta|link|form|input|button|textarea|select)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>|<\s*(script|iframe|object|embed|applet|base|meta|link|input|button)\b[^>]*\/?>/gi;

const DANGEROUS_SVG_TAGS_RE =
  /<\s*(script|iframe|object|embed|applet|base|meta|link|form|animate|set)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>|<\s*(script|iframe|object|embed|applet|base|meta|link|animate|set)\b[^>]*\/?>/gi;

// Matches inline event handler attributes such as onload="...", onclick='...', onerror=alert(1)
const EVENT_HANDLER_ATTR_RE =
  /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

// Matches javascript:, vbscript:, or data:text/html in href / xlink:href / src / action / formaction
const DANGEROUS_URL_ATTR_RE =
  /(\s+(?:xlink:href|href|src|action|formaction|poster)\s*=\s*)(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html|data\s*:\s*image\/svg\+xml)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html|data\s*:\s*image\/svg\+xml)[^']*'|[^\s>]*?(?:javascript|vbscript):[^\s>]*)/gi;

// Matches external <use href="https://..."> in SVG (only internal #fragment refs are allowed)
const EXTERNAL_SVG_USE_RE =
  /(<use\b[^>]*?\s+(?:xlink:href|href)\s*=\s*)(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi;

// Matches CSS expression(...) or javascript: inside inline style attributes
const DANGEROUS_STYLE_RE =
  /(\s+style\s*=\s*)(?:"[^"]*(?:expression\s*\(|javascript\s*:|behavior\s*:|@import)[^"]*"|'[^']*(?:expression\s*\(|javascript\s*:|behavior\s*:|@import)[^']*')/gi;

/**
 * Defense-in-depth sanitizer for HTML fragments rendered via HtmlRichContent.
 * Preserves headings, prose, tables, math, code blocks, and safe images/links
 * while stripping executable tags, inline event handlers, and unsafe URL schemes.
 */
export function sanitizeRichHtml(html: string): string {
  if (!html) return "";
  let out = html;
  // Loop tag removal to defeat nested/reconstructed tags like <scr<script>ipt>
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(DANGEROUS_HTML_TAGS_RE, "");
  }
  out = out.replace(EVENT_HANDLER_ATTR_RE, "");
  out = out.replace(DANGEROUS_URL_ATTR_RE, '$1""');
  out = out.replace(DANGEROUS_STYLE_RE, "");
  return out;
}

/**
 * Defense-in-depth sanitizer for SVG markup rendered by Mermaid or Canvas Stencils.
 * Preserves SVG geometry, gradients, filters, foreignObject labels, and internal `#id` refs
 * while stripping scripts, inline event handlers, dangerous URL schemes, and external `<use>` refs.
 */
export function sanitizeSvgMarkup(svg: string): string {
  if (!svg) return "";
  let out = svg;
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(DANGEROUS_SVG_TAGS_RE, "");
  }
  out = out.replace(EVENT_HANDLER_ATTR_RE, "");
  out = out.replace(DANGEROUS_URL_ATTR_RE, '$1""');
  out = out.replace(EXTERNAL_SVG_USE_RE, '$1""');
  out = out.replace(DANGEROUS_STYLE_RE, "");
  return out;
}
