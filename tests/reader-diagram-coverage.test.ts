import { describe, expect, it, afterEach } from "vitest";
import { parseHTML } from "linkedom";
import {
  isMermaidLanguage,
  isSvgMarkup,
  looksLikeMermaidCode,
  splitPlainTextDiagramBlocks,
} from "@/components/viewer/mermaid-format-helpers";
import { splitHtmlIntoRichSegments } from "@/components/viewer/HtmlRichContent";
import { htmlAdapter } from "@/lib/adapters/html";

const originalDOMParser = globalThis.DOMParser;
const originalNode = globalThis.Node;

function installLinkedomDomParser() {
  class LinkedomDOMParser {
    parseFromString(str: string) {
      return parseHTML(`<!doctype html><html><body>${str}</body></html>`).document;
    }
  }
  const sampleDoc = parseHTML("<div></div>").document;
  (globalThis as unknown as Record<string, unknown>).DOMParser = LinkedomDOMParser;
  (globalThis as unknown as Record<string, unknown>).Node = {
    ELEMENT_NODE: sampleDoc.documentElement.nodeType,
    TEXT_NODE: 3,
  };
}

afterEach(() => {
  (globalThis as unknown as Record<string, unknown>).DOMParser = originalDOMParser;
  (globalThis as unknown as Record<string, unknown>).Node = originalNode;
});

describe("reader diagram format helpers", () => {
  it("recognizes mermaid and mmd language tags", () => {
    expect(isMermaidLanguage("mermaid")).toBe(true);
    expect(isMermaidLanguage("MMD")).toBe(true);
    expect(isMermaidLanguage("typescript")).toBe(false);
  });

  it("detects unlabelled mermaid diagrams accurately", () => {
    expect(
      looksLikeMermaidCode("flowchart TD\n  A[Start] --> B[End]")
    ).toBe(true);
    expect(
      looksLikeMermaidCode("%%{init: {'theme':'base'}}%%\nsequenceDiagram\n  A->>B: Hi")
    ).toBe(true);
    expect(looksLikeMermaidCode("flowchart TD")).toBe(false);
    expect(looksLikeMermaidCode("const x = 1;\nconsole.log(x);")).toBe(false);
  });

  it("detects standalone svg markup", () => {
    expect(isSvgMarkup('<svg viewBox="0 0 10 10"><circle r="4"/></svg>')).toBe(true);
    expect(isSvgMarkup("<div>not svg</div>")).toBe(false);
  });

  it("splits plain text (.txt) with embedded fenced mermaid and svg blocks", () => {
    const sample = [
      "Giới thiệu kiến trúc:",
      "```mermaid",
      "graph LR",
      "  Client --> API",
      "```",
      "Sơ đồ SVG:",
      "```svg",
      '<svg width="10" height="10"></svg>',
      "```",
      "Kết thúc.",
    ].join("\n");

    const segments = splitPlainTextDiagramBlocks(sample);
    expect(segments).toEqual([
      { kind: "text", content: "Giới thiệu kiến trúc:" },
      { kind: "mermaid", code: "graph LR\n  Client --> API" },
      { kind: "text", content: "Sơ đồ SVG:" },
      { kind: "code", language: "svg", code: '<svg width="10" height="10"></svg>' },
      { kind: "text", content: "Kết thúc." },
    ]);
  });
});

describe("HtmlRichContent segmentation", () => {
  it("extracts mermaid, unlabelled mermaid, svg, and code blocks while preserving surrounding HTML", () => {
    installLinkedomDomParser();
    const html = [
      "<p>Intro paragraph</p>",
      '<pre><code class="language-mermaid">flowchart LR\n  A --&gt; B</code></pre>',
      '<div class="mermaid">mindmap\n  root((Core))\n    Child</div>',
      "<section><pre><code>sequenceDiagram\n  Alice-&gt;&gt;Bob: Hello</code></pre></section>",
      '<pre><code>&lt;svg width="20" height="20"&gt;&lt;/svg&gt;</code></pre>',
      '<pre><code class="language-ts">const n = 42;</code></pre>',
      "<p>Closing paragraph</p>",
    ].join("");

    const segments = splitHtmlIntoRichSegments(html);
    expect(segments).toHaveLength(7);
    expect(segments[0]).toEqual({ kind: "html", html: "<p>Intro paragraph</p>" });
    expect(segments[1]).toEqual({ kind: "mermaid", code: "flowchart LR\n  A --> B" });
    expect(segments[2]).toEqual({ kind: "mermaid", code: "mindmap\n  root((Core))\n    Child" });
    expect(segments[3]).toEqual({ kind: "mermaid", code: "sequenceDiagram\n  Alice->>Bob: Hello" });
    expect(segments[4]).toEqual({ kind: "code", language: "svg", code: '<svg width="20" height="20"></svg>' });
    expect(segments[5]).toEqual({ kind: "code", language: "ts", code: "const n = 42;" });
    expect(segments[6]).toEqual({ kind: "html", html: "<p>Closing paragraph</p>" });
  });
});

describe("HTML adapter diagram class preservation", () => {
  it("preserves safe language-* and mermaid classes while stripping arbitrary classes", async () => {
    const rawHtml = `<!doctype html><html><body><article>
      <h1>Diagram Doc</h1>
      <p class="evil-class">Overview</p>
      <pre><code class="language-mermaid evil-class">flowchart TD\nA --&gt; B</code></pre>
      <div class="mermaid another-bad-class">graph LR\nX --&gt; Y</div>
    </article></body></html>`;

    const parsed = await htmlAdapter.parse(Buffer.from(rawHtml, "utf8"), "diagrams.html");
    const combined = parsed.sections.map((s) => s.content).join("\n");
    expect(combined).toContain('class="language-mermaid"');
    expect(combined).toContain('class="mermaid"');
    expect(combined).not.toContain("evil-class");
    expect(combined).not.toContain("another-bad-class");
  });
});
