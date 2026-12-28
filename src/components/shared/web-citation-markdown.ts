export interface WebCitationSource {
  id: string;
  url: string;
  title: string;
  snippet?: string;
  domain?: string;
  publishedDate?: string;
  category?: "official" | "academic" | "docs" | "news" | "reference" | "community" | "web";
  readStatus?: "full" | "pdf" | "playwright" | "snippet";
}

/**
 * Replaces inline web citation markers ([1], [2] in standard mode or [W1], [W2]
 * in course mode) outside code fences, inline code, and math blocks with
 * internal `#pw-web-N` markdown links so RichMarkdown can render them as
 * clickable DeepSeek-style citation badges.
 */
export function injectWebCitationTokens(
  markdown: string,
  sourceCount: number,
  prefix: "numeric" | "W" = "numeric"
): string {
  if (!markdown || sourceCount <= 0) return markdown;

  const segments = markdown.split(
    /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g
  );
  const pattern =
    prefix === "W"
      ? /\[W(\d{1,3})\](?!\(|:)/g
      : /(?<!\[)\[(\d{1,3})\](?!\(|:|\])/g;

  return segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(pattern, (match, numStr: string) => {
        const idx = Number(numStr);
        if (idx >= 1 && idx <= sourceCount) {
          const label = prefix === "W" ? `W${idx}` : `${idx}`;
          return `[${label}](#pw-web-${idx})`;
        }
        return match;
      });
    })
    .join("");
}

export function formatWebCitationTooltip(src: WebCitationSource): string {
  const host =
    src.domain ||
    (() => {
      try {
        return new URL(src.url).hostname.replace(/^www\./, "");
      } catch {
        return src.url;
      }
    })();
  const header = [src.title, host, src.publishedDate].filter(Boolean).join(" · ");
  if (src.snippet) {
    return `${header}\n${src.snippet.slice(0, 200)}`;
  }
  return header;
}
