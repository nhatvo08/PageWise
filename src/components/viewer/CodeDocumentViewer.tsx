import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { useEffect, useRef } from "react";
import hljs from "highlight.js";
import "highlight.js/styles/github-dark.css";
import { useApp } from "@/components/providers/AppProvider";
import type { AttachmentProps } from "./AttachmentPanel";
export default function CodeDocumentViewer({ document: doc, currentUnit, onNavigate, navigationRequest }: AttachmentProps) {
  const { t } = useApp(),
    ref = useRef<HTMLElement>(null);
  const s = doc.sections[currentUnit - 1];
  const language = s.heading.endsWith("markdown") ? "markdown" : String(doc.mediaMeta?.language || "");
  const snippet = navigationRequest?.snippet?.trim().split("\n")[0] || "";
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
      {s.heading.endsWith("markdown") ? (
        <div className="reader-prose p-4">
          <RichMarkdown content={s.content} />
        </div>
      ) : (
        <pre className="hljs min-w-max p-3 text-xs leading-6">
          {s.content.split("\n").map((line, i) => {
            const active = snippet && line.includes(snippet);
            const Tag = active ? "mark" : "span";
            return (
              <Tag className={active ? "block bg-sky-900 text-white ring-1 ring-sky-400" : "block"} key={i}>
                <span className="mr-4 inline-block w-12 select-none text-right opacity-50">
                  {i + 1 + (doc.mediaMeta?.notebook ? 0 : 250 * (currentUnit - 1))}
                </span>
                {hljs.getLanguage(language) ? (
                  <code dangerouslySetInnerHTML={{ __html: hljs.highlight(line, { language }).value }} />
                ) : (
                  line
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
