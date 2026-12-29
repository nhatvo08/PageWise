import {
  extractDomain,
  type ExtractedWebPayload,
  type StructuredWebItem,
  type WebExtractContext,
} from "../types";

function decodeHtmlEntitiesBasic(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stackExchangeSiteSlug(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host === "stackoverflow.com") return "stackoverflow";
  if (host === "superuser.com") return "superuser";
  if (host === "serverfault.com") return "serverfault";
  if (host === "askubuntu.com") return "askubuntu";
  if (host === "mathoverflow.net") return "mathoverflow";
  const sub = /^([a-z0-9-]+)\.stackexchange\.com$/.exec(host);
  return sub?.[1] || null;
}

export async function fetchStackExchangeStructured(
  url: URL,
  ctx: WebExtractContext
): Promise<ExtractedWebPayload | null> {
  const qMatch = /\/questions\/(\d+)/i.exec(url.pathname);
  const site = stackExchangeSiteSlug(url.hostname);
  if (!qMatch?.[1] || !site) return null;
  const qId = qMatch[1];

  const qRes = await ctx.fetchJson<{
    items?: Array<{
      question_id: number;
      title?: string;
      body?: string;
      score?: number;
      view_count?: number;
      answer_count?: number;
      creation_date?: number;
      tags?: string[];
      link?: string;
      owner?: { display_name?: string };
    }>;
  }>(`https://api.stackexchange.com/2.3/questions/${qId}?site=${encodeURIComponent(site)}&filter=withbody`);
  const q = qRes?.items?.[0];
  if (!q?.body) return null;

  const aRes = await ctx.fetchJson<{
    items?: Array<{
      answer_id: number;
      body?: string;
      score?: number;
      is_accepted?: boolean;
      creation_date?: number;
      owner?: { display_name?: string };
    }>;
  }>(
    `https://api.stackexchange.com/2.3/questions/${qId}/answers?order=desc&sort=votes&site=${encodeURIComponent(site)}&filter=withbody&pagesize=${Math.min(50, ctx.maxComments)}`
  );

  const title = decodeHtmlEntitiesBasic(q.title || "Stack Overflow Question");
  const qAuthor = decodeHtmlEntitiesBasic(q.owner?.display_name || "");
  const items: StructuredWebItem[] = [
    {
      id: `se-q-${qId}`,
      role: "op",
      depth: 0,
      author: qAuthor || undefined,
      isOp: true,
      timestamp: q.creation_date ? new Date(q.creation_date * 1000).toISOString() : undefined,
      score: q.score,
      html: q.body,
    },
  ];

  const sortedAnswers = [...(aRes?.items || [])].sort((a, b) => {
    if (a.is_accepted && !b.is_accepted) return -1;
    if (!a.is_accepted && b.is_accepted) return 1;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  for (const ans of sortedAnswers.slice(0, ctx.maxComments)) {
    if (!ans.body) continue;
    items.push({
      id: `se-a-${ans.answer_id}`,
      role: ans.is_accepted ? "accepted_answer" : "answer",
      depth: 0,
      author: ans.owner?.display_name ? decodeHtmlEntitiesBasic(ans.owner.display_name) : undefined,
      authorBadge: ans.is_accepted ? "Accepted" : undefined,
      timestamp: ans.creation_date ? new Date(ans.creation_date * 1000).toISOString() : undefined,
      score: ans.score,
      html: ans.body,
    });
  }

  const domain = extractDomain(url.href);
  return {
    kind: "qa",
    platform: "stackoverflow",
    title,
    author: qAuthor,
    siteName: site === "stackoverflow" ? "Stack Overflow" : domain,
    domain,
    canonicalUrl: q.link || url.href,
    publishedAt: q.creation_date ? new Date(q.creation_date * 1000).toISOString() : undefined,
    items,
    stats: {
      views: q.view_count,
      likes: q.score,
      comments: q.answer_count ?? Math.max(0, items.length - 1),
    },
    suggestedTags: Array.from(new Set(["qa", "stackoverflow", ...(q.tags || []).slice(0, 4)])),
  };
}
