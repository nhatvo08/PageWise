"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeKatex from "rehype-katex";
import {
  ChevronUp,
  ChevronDown,
  Info,
  Lightbulb,
  AlertCircle,
  AlertTriangle,
  Flame,
  CheckCircle2,
  HelpCircle,
  Quote,
  StickyNote,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { MermaidBlock } from "./MermaidBlock";
import { CodeBlock } from "./CodeBlock";
import { useScrollUnitTracker } from "./useScrollUnitTracker";
import { scrollAndFlashPassageInUnit } from "./highlight-locator";
import {
  applyUnitDomDecorations,
  unwrapManagedMarks,
} from "./dom-highlights";
import type { ActiveExactMatch } from "./DocumentFindBar";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem, NavigationRequest } from "./types";

// Safe HTML sanitization schema that keeps math classes for rehype-katex & rich academic tags
const SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames || []),
    "details",
    "summary",
    "kbd",
    "mark",
    "figure",
    "figcaption",
    "abbr",
    "ins",
    "del",
    "sub",
    "sup",
    "section",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] || []), "className", "id", "title", "dir"],
    code: [["className", /^language-/, "math-inline", "math-display"]],
    span: [["className", /^math/]],
    div: [["className", /^math/]],
    input: ["type", "checked", "disabled"],
    details: ["open"],
    td: ["align", "colSpan", "rowSpan"],
    th: ["align", "colSpan", "rowSpan"],
    img: ["src", "alt", "title", "width", "height"],
  },
};

// Stable module-level plugin arrays (rehypeKatex runs AFTER rehypeSanitize so KaTeX HTML is preserved)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REMARK_PLUGINS: any[] = [remarkFrontmatter, remarkGfm, remarkMath];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REHYPE_PLUGINS: any[] = [
  rehypeRaw,
  [rehypeSanitize, SANITIZE_SCHEMA],
  rehypeKatex,
];

const WINDOW_BATCH = 8;

type CalloutKind =
  | "NOTE"
  | "TIP"
  | "IMPORTANT"
  | "WARNING"
  | "CAUTION"
  | "INFO"
  | "SUCCESS"
  | "QUESTION"
  | "EXAMPLE"
  | "QUOTE";

const CALLOUT_CONFIG: Record<
  CalloutKind,
  {
    label: string;
    color: string;
    bg: string;
    icon: typeof Info;
  }
> = {
  NOTE: {
    label: "Note",
    color: "#2563eb",
    bg: "rgba(37, 99, 235, 0.08)",
    icon: Info,
  },
  INFO: {
    label: "Info",
    color: "#2563eb",
    bg: "rgba(37, 99, 235, 0.08)",
    icon: Info,
  },
  TIP: {
    label: "Tip",
    color: "#15803d",
    bg: "rgba(21, 128, 61, 0.08)",
    icon: Lightbulb,
  },
  SUCCESS: {
    label: "Success",
    color: "#15803d",
    bg: "rgba(21, 128, 61, 0.08)",
    icon: CheckCircle2,
  },
  IMPORTANT: {
    label: "Important",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    icon: AlertCircle,
  },
  EXAMPLE: {
    label: "Example",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    icon: Lightbulb,
  },
  WARNING: {
    label: "Warning",
    color: "#b45309",
    bg: "rgba(217, 119, 6, 0.1)",
    icon: AlertTriangle,
  },
  QUESTION: {
    label: "Question",
    color: "#b45309",
    bg: "rgba(217, 119, 6, 0.1)",
    icon: HelpCircle,
  },
  CAUTION: {
    label: "Caution",
    color: "#dc2626",
    bg: "rgba(220, 38, 38, 0.09)",
    icon: Flame,
  },
  QUOTE: {
    label: "Quote",
    color: "var(--accent)",
    bg: "var(--bg-secondary)",
    icon: Quote,
  },
};

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return "";
}

function stripCalloutMarkerFromNode(
  node: React.ReactNode
): { cleaned: React.ReactNode; customTitle?: string; kind?: CalloutKind } {
  const arr = React.Children.toArray(node);
  const firstIdx = arr.findIndex((c) => !(typeof c === "string" && c.trim() === ""));
  if (firstIdx === -1) return { cleaned: node };

  const first = arr[firstIdx];
  if (
    !React.isValidElement<{ children?: React.ReactNode }>(first) ||
    first.type !== "p"
  ) {
    return { cleaned: node };
  }

  const pChildren = React.Children.toArray(first.props.children);
  const firstText = pChildren[0];
  if (typeof firstText !== "string") return { cleaned: node };

  const match = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|INFO|SUCCESS|QUESTION|EXAMPLE|QUOTE)\][ \t]*([^\n]*)(?:\n([\s\S]*))?$/i.exec(
    firstText
  );
  if (!match) return { cleaned: node };

  const kind = match[1].toUpperCase() as CalloutKind;
  const customTitle = match[2]?.trim() || undefined;
  const remainder = match[3] ?? "";

  const nextPChildren = [...pChildren];
  if (remainder) {
    nextPChildren[0] = remainder;
  } else {
    nextPChildren.shift();
    // Remove leading <br> if present right after [!TYPE]\n
    if (
      React.isValidElement(nextPChildren[0]) &&
      nextPChildren[0].type === "br"
    ) {
      nextPChildren.shift();
    }
  }

  const nextArr = [...arr];
  if (nextPChildren.length > 0) {
    nextArr[firstIdx] = React.cloneElement(first, { key: first.key }, nextPChildren);
  } else {
    nextArr.splice(firstIdx, 1);
  }

  return { cleaned: nextArr, kind, customTitle };
}

function MarkdownImage({
  src,
  alt,
  title,
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [zoomed, setZoomed] = useState(false);
  if (!src) return null;

  return (
    <>
      <figure data-pw-no-decorate="true" className="my-5 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt || ""}
          title={title}
          onClick={() => setZoomed(true)}
          className="mx-auto max-w-full rounded-xl border cursor-zoom-in transition-transform hover:opacity-95"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        {alt && (
          <figcaption
            className="mt-2 text-xs font-sans italic"
            style={{ color: "var(--text-muted)" }}
          >
            {alt}
          </figcaption>
        )}
      </figure>
      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 cursor-zoom-out"
          style={{ backgroundColor: "rgba(0,0,0,0.8)" }}
          onClick={() => setZoomed(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt || ""}
            className="max-h-[90vh] max-w-[92vw] rounded-xl shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  // Handle fenced code blocks (Mermaid diagrams, syntax-highlighted code, ASCII box diagrams, SVG)
  pre({ children }) {
    const childArr = React.Children.toArray(children);
    const codeEl = childArr[0];
    if (
      React.isValidElement<{
        className?: string;
        children?: React.ReactNode;
      }>(codeEl)
    ) {
      const className = codeEl.props.className || "";
      const langMatch = /language-([^\s]+)/i.exec(className);
      const language = (langMatch?.[1] || "").toLowerCase();
      const rawCode = extractPlainText(codeEl.props.children).replace(/\n$/, "");

      if (language === "mermaid") {
        return <MermaidBlock code={rawCode} />;
      }
      return <CodeBlock language={language} code={rawCode} />;
    }
    return <pre>{children}</pre>;
  },

  // GitHub / Obsidian Callout Alerts ([!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION], ...)
  blockquote({ children }) {
    const { kind, customTitle, cleaned } = stripCalloutMarkerFromNode(children);
    if (kind) {
      const cfg = CALLOUT_CONFIG[kind];
      const Icon = cfg.icon;
      return (
        <aside
          className="pw-callout my-4 rounded-xl border px-4 py-3 text-[0.95em]"
          style={{
            backgroundColor: cfg.bg,
            borderColor: "var(--border-subtle)",
            borderLeftWidth: "4px",
            borderLeftColor: cfg.color,
          }}
        >
          <div
            className="mb-1.5 flex items-center gap-2 text-xs font-sans font-bold uppercase tracking-wide"
            style={{ color: cfg.color }}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{customTitle || cfg.label}</span>
          </div>
          <div className="pw-callout-body [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
            {cleaned}
          </div>
        </aside>
      );
    }
    return <blockquote>{children}</blockquote>;
  },

  // Responsive scrollable tables
  table({ children }) {
    return (
      <div
        className="my-5 overflow-x-auto rounded-xl border"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <table className="m-0">{children}</table>
      </div>
    );
  },

  // Safe external links
  a({ href, children, ...rest }) {
    const isExternal = href && /^https?:\/\//i.test(href);
    return (
      <a
        href={href}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        {...rest}
      >
        {children}
      </a>
    );
  },

  // Interactive zoomable images
  img(props) {
    return <MarkdownImage {...props} />;
  },
};

const MarkdownSectionBody = React.memo(function MarkdownSectionBody({
  content,
  isPlainText,
}: {
  content: string;
  isPlainText: boolean;
}) {
  if (isPlainText) {
    return <div className="whitespace-pre-wrap">{content}</div>;
  }
  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      components={MARKDOWN_COMPONENTS}
    >
      {content}
    </ReactMarkdown>
  );
});

interface MarkdownSectionCardProps {
  section: RenderedSection;
  isPlainText: boolean;
  sectionHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  isFlashed: boolean;
  onQuickNote?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}

const MarkdownSectionCard = React.memo(function MarkdownSectionCard({
  section,
  isPlainText,
  sectionHighlights,
  activeHighlightId,
  searchQuery = "",
  activeSearchIndex = -1,
  noteCount,
  isFlashed,
  onQuickNote,
  onInspectHighlight,
}: MarkdownSectionCardProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const highlightCount = sectionHighlights?.length || 0;
  const showHeading =
    section.heading &&
    section.heading.trim().toLowerCase() !== section.unitLabel.trim().toLowerCase();

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const { activeSearchEl } = applyUnitDomDecorations(el, {
      highlights: sectionHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    if (activeSearchEl) {
      activeSearchEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return () => {
      unwrapManagedMarks(el);
    };
  }, [
    section.content,
    isPlainText,
    sectionHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
  ]);

  const handleBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onInspectHighlight || !sectionHighlights?.length) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
      "mark[data-hl-id]"
    );
    if (!target) return;
    const hlId = target.getAttribute("data-hl-id");
    const found = sectionHighlights.find((h) => h.id === hlId);
    if (!found) return;
    e.stopPropagation();
    const box = target.getBoundingClientRect();
    onInspectHighlight(found, {
      top: box.top,
      left: box.left,
      width: box.width,
      height: box.height,
    });
  };

  return (
    <section
      data-unit-index={section.unitIndex}
      data-unit-label={section.unitLabel}
      className="group mb-8 rounded-xl p-2 -mx-2 transition-shadow"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 320px",
        boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
        backgroundColor: isFlashed ? "var(--accent-soft)" : undefined,
      }}
    >
      <div
        className="mb-2 flex items-center justify-between gap-2 border-b pb-1.5 text-[11px] font-sans select-none"
        style={{
          color: "var(--text-muted)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="rounded px-1.5 py-0.5 font-semibold shrink-0"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {section.unitLabel}
          </span>
          {showHeading && (
            <span className="truncate font-medium">{section.heading}</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {noteCount > 0 && (
            <span
              className="inline-flex items-center gap-0.5 font-medium"
              style={{ color: "var(--accent)" }}
            >
              <StickyNote className="h-3 w-3" />
              <span>{noteCount}</span>
            </span>
          )}
          {highlightCount > 0 && (
            <span style={{ color: "var(--accent)" }}>
              {highlightCount} hl
            </span>
          )}
          {onQuickNote && (
            <button
              type="button"
              onClick={() => onQuickNote(section.unitIndex)}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium opacity-70 group-hover:opacity-100 cursor-pointer transition-opacity hover:border-[var(--accent)] hover:text-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <StickyNote className="h-2.5 w-2.5" />
              <span>+ Ghi chú</span>
            </button>
          )}
        </div>
      </div>

      <div ref={bodyRef} onClick={handleBodyClick}>
        <MarkdownSectionBody
          content={section.content}
          isPlainText={isPlainText}
        />
      </div>
    </section>
  );
});

interface MarkdownViewerProps {
  documentId?: string;
  sections: RenderedSection[];
  initialUnit?: number;
  currentUnit?: number;
  isPlainText?: boolean;
  highlights: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchTarget?: ActiveExactMatch | null;
  noteCounts?: Map<number, number>;
  navigationRequest: NavigationRequest | null;
  onUnitChange: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}

type PendingScrollAnchor =
  | { kind: "preserve-top"; scrollTop: number }
  | { kind: "anchor-unit"; unitIndex: number; offsetTop: number };

export const MarkdownViewer = React.memo(function MarkdownViewer({
  documentId,
  sections,
  initialUnit = 1,
  currentUnit,
  isPlainText = false,
  highlights,
  activeHighlightId: externalActiveHighlightId,
  searchQuery = "",
  activeSearchTarget = null,
  noteCounts,
  navigationRequest,
  onUnitChange,
  onQuickNoteForUnit,
  onInspectHighlight,
}: MarkdownViewerProps) {
  const { typography } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef<PendingScrollAnchor | null>(null);
  const navLockUntilRef = useRef<number>(0);
  const [flashUnit, setFlashUnit] = useState<number | null>(null);
  const [flashHighlightId, setFlashHighlightId] = useState<string | null>(null);

  const total = sections.length;
  const clampStart = useCallback(
    (unit: number) => Math.max(0, Math.min(Math.max(0, total - 1), unit - 1)),
    [total]
  );

  const [range, setRange] = useState<[number, number]>(() => {
    const start = Math.max(0, clampStart(initialUnit) - 1);
    const end = Math.min(total, start + WINDOW_BATCH);
    return [start, end];
  });

  // One-time initial scroll per document when resuming past unit 1
  const didInitialScrollRef = useRef<string | null>(null);
  useEffect(() => {
    const docKey = documentId ?? "__default__";
    if (didInitialScrollRef.current === docKey) return;
    didInitialScrollRef.current = docKey;
    if (initialUnit <= 1) return;

    navLockUntilRef.current = Date.now() + 700;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector<HTMLElement>(
          `[data-unit-index="${initialUnit}"]`
        );
        el?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [documentId, initialUnit]);

  useEffect(() => {
    if (!navigationRequest) return;
    const targetIdx = sections.findIndex(
      (s) => s.unitIndex === navigationRequest.unitIndex
    );
    if (targetIdx === -1) return;

    pendingScrollRef.current = null;
    navLockUntilRef.current = Date.now() + 700;
    setRange((prev) => {
      if (targetIdx >= prev[0] && targetIdx < prev[1]) return prev;
      const start = Math.max(0, targetIdx - 1);
      const end = Math.min(total, start + WINDOW_BATCH);
      return [start, end];
    });

    if (navigationRequest.highlightId) {
      setFlashHighlightId(navigationRequest.highlightId);
      window.setTimeout(() => setFlashHighlightId(null), 2600);
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector<HTMLElement>(
          `[data-unit-index="${navigationRequest.unitIndex}"]`
        );
        if (el) {
          if (navigationRequest.matchOccurrenceIndex !== undefined) {
            const matchEl = el.querySelector<HTMLElement>(
              'mark[data-search-active="true"]'
            );
            if (matchEl) {
              matchEl.scrollIntoView({ behavior: "smooth", block: "center" });
            } else {
              el.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          } else if (navigationRequest.highlightId) {
            const hlEl = el.querySelector<HTMLElement>(
              `mark[data-hl-id="${navigationRequest.highlightId}"]`
            );
            if (hlEl) {
              hlEl.scrollIntoView({ behavior: "smooth", block: "center" });
            } else {
              scrollAndFlashPassageInUnit(el, navigationRequest.snippet);
            }
          } else {
            scrollAndFlashPassageInUnit(el, navigationRequest.snippet);
          }
          setFlashUnit(navigationRequest.unitIndex);
          setTimeout(() => setFlashUnit(null), 1400);
        }
      });
    });
  }, [navigationRequest, sections, total]);

  const visibleSections = useMemo(
    () => sections.slice(range[0], range[1]),
    [sections, range]
  );

  useScrollUnitTracker({
    containerRef,
    onUnitChange,
    currentUnit: currentUnit ?? initialUnit,
    lockUntilRef: navLockUntilRef,
    depsKey: `${range[0]}-${range[1]}`,
  });

  const highlightsByUnit = useMemo(() => {
    const map = new Map<number, HighlightItem[]>();
    for (const h of highlights) {
      const list = map.get(h.unitIndex);
      if (list) list.push(h);
      else map.set(h.unitIndex, [h]);
    }
    return map;
  }, [highlights]);

  // Smooth auto-load next batch when reader approaches the bottom of loaded sections
  useEffect(() => {
    const sentinel = bottomSentinelRef.current;
    const container = containerRef.current;
    if (!sentinel || !container || range[1] >= total) return;
    if (typeof IntersectionObserver === "undefined") return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          pendingScrollRef.current = {
            kind: "preserve-top",
            scrollTop: container.scrollTop,
          };
          setRange(([start, end]) =>
            end < total ? [start, Math.min(total, end + WINDOW_BATCH)] : [start, end]
          );
        }
      },
      { root: container, rootMargin: "320px 0px" }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [range, total]);

  const resolvedActiveHighlightId =
    externalActiveHighlightId || flashHighlightId;

  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    const container = containerRef.current;
    if (!pending || !container) return;
    pendingScrollRef.current = null;

    if (pending.kind === "preserve-top") {
      if (Math.abs(container.scrollTop - pending.scrollTop) > 1) {
        container.scrollTop = pending.scrollTop;
      }
      return;
    }

    const anchorEl = container.querySelector<HTMLElement>(
      `[data-unit-index="${pending.unitIndex}"]`
    );
    if (!anchorEl) return;

    const containerTop = container.getBoundingClientRect().top;
    const nextOffsetTop = anchorEl.getBoundingClientRect().top - containerTop;
    const delta = nextOffsetTop - pending.offsetTop;
    if (Math.abs(delta) > 1) {
      container.scrollTop += delta;
      const postOffsetTop = anchorEl.getBoundingClientRect().top - containerTop;
      const residual = postOffsetTop - pending.offsetTop;
      if (Math.abs(residual) > 1) {
        container.scrollTop += residual;
      }
    }
  }, [range]);

  const loadPrevious = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const container = containerRef.current;
    const firstSection = sections[range[0]];
    if (container && firstSection) {
      const anchorEl = container.querySelector<HTMLElement>(
        `[data-unit-index="${firstSection.unitIndex}"]`
      );
      if (anchorEl) {
        const offsetTop =
          anchorEl.getBoundingClientRect().top -
          container.getBoundingClientRect().top;
        pendingScrollRef.current = {
          kind: "anchor-unit",
          unitIndex: firstSection.unitIndex,
          offsetTop,
        };
      }
    }
    setRange(([start, end]) => [Math.max(0, start - WINDOW_BATCH), end]);
  };

  const loadNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const container = containerRef.current;
    if (container) {
      pendingScrollRef.current = {
        kind: "preserve-top",
        scrollTop: container.scrollTop,
      };
    }
    setRange(([start, end]) => [start, Math.min(total, end + WINDOW_BATCH)]);
  };

  const fontClass =
    typography.fontFamily === "serif"
      ? "font-serif"
      : typography.fontFamily === "mono"
        ? "font-mono"
        : "font-sans";

  return (
    <div ref={containerRef} className="h-full overflow-y-auto px-6 py-8 sm:px-10">
      <div
        className={`mx-auto max-w-3xl reader-prose ${fontClass}`}
        style={{
          fontSize: `${typography.fontSize}px`,
          lineHeight: typography.lineHeight,
        }}
      >
        {range[0] > 0 && (
          <div
            className="mb-6 flex justify-center font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadPrevious}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium cursor-pointer transition-colors hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>
                Tải các mục trước (Mục {Math.max(1, range[0] - WINDOW_BATCH + 1)}–{range[0]})
              </span>
            </button>
          </div>
        )}

        {visibleSections.map((sec) => (
          <MarkdownSectionCard
            key={sec.unitIndex}
            section={sec}
            isPlainText={isPlainText}
            sectionHighlights={highlightsByUnit.get(sec.unitIndex)}
            activeHighlightId={resolvedActiveHighlightId}
            searchQuery={searchQuery}
            activeSearchIndex={
              activeSearchTarget?.unitIndex === sec.unitIndex
                ? activeSearchTarget.occurrenceInUnit
                : -1
            }
            noteCount={noteCounts?.get(sec.unitIndex) || 0}
            isFlashed={flashUnit === sec.unitIndex}
            onQuickNote={onQuickNoteForUnit}
            onInspectHighlight={onInspectHighlight}
          />
        ))}

        {range[1] < total && (
          <div
            ref={bottomSentinelRef}
            className="mt-6 mb-8 flex flex-col items-center gap-2 font-sans"
            style={{ overflowAnchor: "none" }}
          >
            <button
              type="button"
              onClick={loadNext}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <span>
                Đọc tiếp Mục {range[1] + 1}–{Math.min(total, range[1] + WINDOW_BATCH)} / {total}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
