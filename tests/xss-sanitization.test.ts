import { describe, it, expect } from "vitest";
import {
  sanitizeRichHtml,
  sanitizeSvgMarkup,
} from "@/lib/security/client-sanitize";
import { highlightCodeAsync } from "@/lib/highlight-loader";
import {
  MAX_REQUEST_BODY_BYTES,
  MAX_REQUEST_BODY_LIMIT,
  MAX_REQUEST_BODY_MB,
} from "@/lib/security/body-limits";

describe("XSS sanitization for dangerouslySetInnerHTML sinks", () => {
  describe("sanitizeRichHtml (HtmlRichContent)", () => {
    it("strips script tags including nested reconstruction tricks", () => {
      const payload =
        '<p>Safe</p><script>alert("xss")</script><scr<script>ipt>alert(2)</script>';
      const clean = sanitizeRichHtml(payload);
      expect(clean).not.toMatch(/<script/i);
      expect(clean).toContain("<p>Safe</p>");
    });

    it("strips inline event handlers and dangerous URL schemes", () => {
      const payload =
        '<img src="https://example.com/a.png" onerror="alert(1)" /><a href="javascript:alert(2)">Click</a><a href="data:text/html,<script>alert(3)</script>">Bad</a>';
      const clean = sanitizeRichHtml(payload);
      expect(clean).not.toMatch(/onerror/i);
      expect(clean).not.toMatch(/javascript:/i);
      expect(clean).not.toMatch(/data:text\/html/i);
      expect(clean).toContain('src="https://example.com/a.png"');
    });

    it("strips iframes, objects, embeds, and CSS expression styles", () => {
      const payload =
        '<iframe srcdoc="<script>alert(1)</script>"></iframe><div style="width: expression(alert(1))">Hi</div><object data="evil.swf"></object>';
      const clean = sanitizeRichHtml(payload);
      expect(clean).not.toMatch(/<iframe/i);
      expect(clean).not.toMatch(/<object/i);
      expect(clean).not.toMatch(/expression\s*\(/i);
      expect(clean).toContain("Hi");
    });

    it("preserves benign academic HTML (headings, tables, code, safe links)", () => {
      const safe =
        '<h2>Theorem 1</h2><p>See <a href="https://example.org/paper">paper</a></p><table><tr><td>42</td></tr></table>';
      expect(sanitizeRichHtml(safe)).toBe(safe);
    });
  });

  describe("sanitizeSvgMarkup (MermaidInteractiveStage & CanvasStencilSvg)", () => {
    it("strips scripts, event handlers, and javascript xlink:href inside SVG", () => {
      const payload =
        '<svg viewBox="0 0 100 100" onload="alert(1)"><script>alert(2)</script><a xlink:href="javascript:alert(3)"><rect width="10" height="10" onclick="evil()"/></a></svg>';
      const clean = sanitizeSvgMarkup(payload);
      expect(clean).not.toMatch(/<script/i);
      expect(clean).not.toMatch(/onload/i);
      expect(clean).not.toMatch(/onclick/i);
      expect(clean).not.toMatch(/javascript:/i);
      expect(clean).toContain("<rect");
    });

    it("blocks external <use href> while preserving internal #fragment <use> refs", () => {
      const payload =
        '<svg><defs><path id="p1" d="M0 0 L10 10"/></defs><use href="#p1"/><use href="https://evil.com/sprite.svg#x"/><use xlink:href="javascript:alert(1)"/></svg>';
      const clean = sanitizeSvgMarkup(payload);
      expect(clean).toContain('href="#p1"');
      expect(clean).not.toContain("https://evil.com/sprite.svg");
      expect(clean).not.toMatch(/javascript:/i);
    });

    it("strips scripts inside foreignObject while keeping safe label HTML", () => {
      const payload =
        '<svg><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span>Node A</span><script>alert(1)</script><img src=x onerror=alert(2)></div></foreignObject></svg>';
      const clean = sanitizeSvgMarkup(payload);
      expect(clean).not.toMatch(/<script/i);
      expect(clean).not.toMatch(/onerror/i);
      expect(clean).toContain("<span>Node A</span>");
    });
  });

  describe("highlightCodeAsync (CodeBlock & CodeExecutionBlock)", () => {
    it("escapes raw HTML/script payloads inside highlighted code blocks", async () => {
      const payload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
      const highlighted = await highlightCodeAsync(payload, "html");
      expect(highlighted).not.toContain("<script>");
      expect(highlighted).not.toContain("onerror=alert(1)>");
      expect(highlighted).toContain("&lt;");
    });
  });

  describe("body-limits consistency", () => {
    it("keeps MB, bytes, and Next.js string limit synchronized", () => {
      expect(MAX_REQUEST_BODY_MB).toBe(64);
      expect(MAX_REQUEST_BODY_BYTES).toBe(64 * 1024 * 1024);
      expect(MAX_REQUEST_BODY_LIMIT).toBe("64mb");
    });
  });
});
