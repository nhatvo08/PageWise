import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { useEffect, useMemo, useRef, useState } from "react";
import { getCachedHighlightJs, loadHighlightJs } from "@/lib/highlight-loader";
import { useApp } from "@/components/providers/AppProvider";
import type { AttachmentProps } from "./AttachmentPanel";

export default function CodeDocumentViewer({ document: doc, currentUnit, onNavigate, navigationRequest }: AttachmentProps) {
  const { t } = useApp(),
    ref = useRef<HTMLElement>(null);
  const s = doc.sections[currentUnit - 1];
  const isMarkdown = s.heading.endsWith("markdown");
  const language = isMarkdown ? "markdown" : String(doc.mediaMeta?.language || "");
  const snippet = navigationRequest?.snippet?.trim().split("\n")[0] || "";
  const [hljsReady, setHljsReady] = useState(() => Boolean(getCachedHighlightJs()));

  useEffect(() => {
    if (isMarkdown || hljsReady || !language) return;
    let cancelled = false;
    void loadHighlightJs().then(() => {
      if (!cancelled) setHljsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isMarkdown, hljsReady, language]);

  const highlightedLines = useMemo(() => {
    const rawLines = s.content.split("\n");
    const hljs = hljsReady ? getCachedHighlightJs() : null;
    if (!hljs || !language || !hljs.getLanguage(language)) {
      return rawLines.map((line) => ({ raw: line, html: null as string | null }));
    }
    return rawLines.map((line) => {
      try {
        return { raw: line, html: hljs.highlight(line, { language, ignoreIllegals: true }).value };
      } catch {
        return { raw: line, html: null as string | null };
      }
    });
  }, [s.content, hljsReady, language]);

  useEffect(() => {
    ref.current?.querySelector("mark")?.scrollIntoView({ block: "center" });
  }, [navigationRequest]);

  return (
    <section ref={ref} className="h-full overflow-auto">
      <header className="sticky top-0 flex items-center gap-3 bg-[var(--bg-primary)] p-3 text-xs">
        <select
          className="min-w-0 flex-1"
          value={"u" + currentUnit}
          onChange={(e) => {
            const item = doc.toc.find((x) => x.id === e.target.value);
            if (item) onNavigate(item.unitIndex, item.anchor);
          }}
        >
          {doc.toc.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        {language}
        <button onClick={() => navigator.clipboard.writeText(s.content)}>{t("uvCopy")}</button>
      </header>
      {isMarkdown ? (
        <div className="reader-prose p-4">
          <RichMarkdown content={s.content} />
        </div>
      ) : (
        <pre className="hljs min-w-max p-3 text-xs leading-6">
          {highlightedLines.map(({ raw, html }, i) => {
            const active = snippet && raw.includes(snippet);
            const Tag = active ? "mark" : "span";
            return (
              <Tag className={active ? "block bg-sky-900 text-white ring-1 ring-sky-400" : "block"} key={i}>
                <span className="mr-4 inline-block w-12 select-none text-right opacity-50">
                  {i + 1 + (doc.mediaMeta?.notebook ? 0 : 250 * (currentUnit - 1))}
                </span>
                {html !== null ? (
                  <code dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  raw
                )}
              </Tag>
            );
          })}
        </pre>
      )}
      {s.notes && <pre className="whitespace-pre-wrap p-4 text-sm">{s.notes}</pre>}
    </section>
  );
}
