import { describe, expect, it } from "vitest";
import { extractWebMeta, webExtractorRegistry } from "@/core";
import {
  ensureWebExtractorsRegistered,
  extractWebFromHtml,
  extractWebFromStructuredClip,
} from "@/lib/adapters/web";
import { globalForumApiExtractorPlugin } from "@/lib/adapters/web/extractors/forum-global-api";
import { techKnowledgeExtractorPlugin } from "@/lib/adapters/web/extractors/tech-knowledge";
import { vietnamForumExtractorPlugin } from "@/lib/adapters/web/extractors/forum-vietnam";
import type { WebExtractContext } from "@/lib/adapters/web/types";

function makeCtx(
  overrides: Omit<Partial<WebExtractContext>, "fetchJson"> & {
    fetchJson?: (url: string, headers?: Record<string, string>) => Promise<unknown>;
  } = {}
): WebExtractContext {
  return {
    maxComments: 50,
    maxForumPages: 2,
    locale: "vi",
    fetchHtml: async () => null,
    ...overrides,
    fetchJson: (overrides.fetchJson as WebExtractContext["fetchJson"]) || (async () => null),
  };
}

describe("Universal Web Extractors", () => {
  it("registers all 6 built-in extractor plugins idempotently", () => {
    ensureWebExtractorsRegistered();
    ensureWebExtractorsRegistered();
    expect(webExtractorRegistry.has("web.social.facebook")).toBe(true);
    expect(webExtractorRegistry.has("web.forum.global-api")).toBe(true);
    expect(webExtractorRegistry.has("web.forum.vietnam-xenforo")).toBe(true);
    expect(webExtractorRegistry.has("web.tech.knowledge")).toBe(true);
    expect(webExtractorRegistry.has("web.social.other")).toBe(true);
    expect(webExtractorRegistry.has("web.generic")).toBe(true);
  });

  it("extracts Facebook post + nested comments while stripping UI noise & tiny emojis", async () => {
    const fbHtml = `<!doctype html><html><head><title>Chia sẻ học máy | Facebook</title></head><body>
      <h1>Cộng đồng AI Việt Nam</h1>
      <div role="article">
        <h3><a href="/user1">Nguyễn Minh</a></h3>
        <div dir="auto">Mình tổng hợp 5 lưu ý cực hay khi fine-tune LLM trên GPU 24GB.</div>
        <div dir="auto">Thích</div>
        <div dir="auto">Phản hồi</div>
        <img src="https://static.xx.fbcdn.net/images/emoji.php/v9/t1/16/1f525.png" width="16" height="16" />
        <img src="https://scontent.fbcdn.net/v/photo1.jpg" width="800" height="600" />
      </div>
      <div role="article" aria-label="Bình luận của Trần An">
        <a role="link"><strong><span>Trần An</span></strong></a>
        <div dir="auto">Cảm ơn bạn, phần LoRA rank rất dễ hiểu!</div>
      </div>
      <div role="article" aria-label="Phản hồi của Nguyễn Minh">
        <a role="link"><strong><span>Nguyễn Minh</span></strong></a>
        <div dir="auto">Cảm ơn bạn đã ủng hộ nhé!</div>
      </div>
    </body></html>`;

    const parsed = await extractWebFromHtml(
      fbHtml,
      "https://www.facebook.com/groups/aivn/posts/123456/",
      { archiveImages: false, locale: "vi" }
    );
    expect(parsed).not.toBeNull();
    const meta = extractWebMeta(parsed!.mediaMeta);
    expect(meta?.platform).toBe("facebook");
    expect(meta?.kind).toBe("social");
    expect(meta?.groupName).toBe("Cộng đồng AI Việt Nam");
    expect(parsed!.sections).toHaveLength(3);
    expect(parsed!.sections[0].plainText).toContain("fine-tune LLM");
    expect(parsed!.sections[0].plainText).not.toContain("Phản hồi\n");
    expect(meta?.sectionMeta?.[0].mediaUrls).toEqual(["https://scontent.fbcdn.net/v/photo1.jpg"]);
    expect(meta?.sectionMeta?.[2].isOp).toBe(true);
    expect(meta?.sectionMeta?.[2].role).toBe("reply");
  });

  it("extracts XenForo (VOZ) forum threads across multiple pages", async () => {
    const page1 = `<!doctype html><html data-template="thread_view"><head>
      <link rel="next" href="/t/review-ban-phim.123/page-2" />
    </head><body>
      <h1 class="p-title-value">Review bàn phím cơ sau 1 năm</h1>
      <article class="message message--post" data-author="vozer_op" data-content="post-1">
        <div class="message-body"><div class="bbWrapper">Bài mở đầu đánh giá chi tiết switch và keycap.</div></div>
      </article>
      <article class="message message--post" data-author="commenter1" data-content="post-2">
        <div class="message-body"><div class="bbWrapper">Con này gõ ổn áp trong tầm giá 2 triệu.</div></div>
      </article>
    </body></html>`;

    const page2 = `<!doctype html><html data-template="thread_view"><body>
      <article class="message message--post" data-author="vozer_op" data-content="post-3">
        <div class="message-body"><div class="bbWrapper">Cập nhật thêm từ OP sau 1 tuần mod foam.</div></div>
      </article>
    </body></html>`;

    const payload = await vietnamForumExtractorPlugin.extractFromHtml!(
      page1,
      "https://voz.vn/t/review-ban-phim.123/",
      makeCtx({
        maxForumPages: 2,
        fetchHtml: async (u) => ({ html: page2, finalUrl: u }),
      })
    );
    expect(payload).not.toBeNull();
    expect(payload!.platform).toBe("xenforo");
    expect(payload!.kind).toBe("forum");
    expect(payload!.stats?.pagesFetched).toBe(2);
    expect(payload!.items).toHaveLength(3);
    expect(payload!.items![0].role).toBe("op");
    expect(payload!.items![2].isOp).toBe(true);
  });

  it("extracts Reddit & Hacker News threads cleanly via Public JSON APIs", async () => {
    const hnPayload = await globalForumApiExtractorPlugin.fetchStructured!(
      new URL("https://news.ycombinator.com/item?id=420000"),
      makeCtx({
        fetchJson: async () => ({
          id: 420000,
          title: "Show HN: SQLite Vector Search",
          author: "pg_dev",
          points: 312,
          text: "<p>Built a lightweight hybrid index.</p>",
          children: [
            {
              id: 420001,
              author: "alice",
              text: "<p>How does recall scale past 100k rows?</p>",
              children: [{ id: 420002, author: "pg_dev", text: "<p>Sub-20ms on SSD.</p>" }],
            },
          ],
        }),
      })
    );
    expect(hnPayload?.platform).toBe("hackernews");
    expect(hnPayload?.items).toHaveLength(3);
    expect(hnPayload?.items?.[2].depth).toBe(1);
    expect(hnPayload?.items?.[2].isOp).toBe(true);

    const redditPayload = await globalForumApiExtractorPlugin.fetchStructured!(
      new URL("https://www.reddit.com/r/MachineLearning/comments/abc123/test/"),
      makeCtx({
        fetchJson: async () => [
          {
            data: {
              children: [
                {
                  data: {
                    id: "abc123",
                    title: "Best RAG chunking strategy?",
                    author: "researcher",
                    subreddit_name_prefixed: "r/MachineLearning",
                    score: 145,
                    selftext: "Comparing fixed vs semantic chunking.",
                    num_comments: 2,
                  },
                },
              ],
            },
          },
          {
            data: {
              children: [
                {
                  kind: "t1",
                  data: {
                    id: "c1",
                    author: "rag_eng",
                    score: 88,
                    body: "Hybrid BM25 + dense vectors wins consistently.",
                  },
                },
              ],
            },
          },
        ],
      })
    );
    expect(redditPayload?.platform).toBe("reddit");
    expect(redditPayload?.groupName).toBe("r/MachineLearning");
    expect(redditPayload?.items).toHaveLength(2);
  });

  it("extracts Stack Overflow Q&A with Accepted Answer and GitHub Issue API", async () => {
    const soHtml = `<html><body>
      <div id="question-header"><h1>How to fix SQLite WAL lock?</h1></div>
      <div id="question">
        <div class="js-vote-count">42</div>
        <div class="js-post-body"><p>Getting SQLITE_BUSY under concurrent writes.</p></div>
      </div>
      <div id="answers">
        <div class="answer accepted-answer" data-answerid="99">
          <div class="js-vote-count">105</div>
          <div class="js-post-body"><p>Set PRAGMA busy_timeout = 5000;</p></div>
        </div>
      </div>
    </body></html>`;

    const soDoc = await extractWebFromHtml(
      soHtml,
      "https://stackoverflow.com/questions/12345/sqlite-wal-lock",
      { archiveImages: false }
    );
    const soMeta = extractWebMeta(soDoc!.mediaMeta);
    expect(soMeta?.kind).toBe("qa");
    expect(soMeta?.platform).toBe("stackoverflow");
    expect(soMeta?.sectionMeta?.[1].role).toBe("accepted_answer");
    expect(soMeta?.sectionMeta?.[1].score).toBe(105);

    const ghPayload = await techKnowledgeExtractorPlugin.fetchStructured!(
      new URL("https://github.com/vercel/next.js/issues/999"),
      makeCtx({
        fetchJson: async (u) =>
          u.includes("/comments")
            ? [{ id: 1, body: "Fixed in canary!", user: { login: "maintainer" }, author_association: "MEMBER" }]
            : { title: "App Router streaming bug", body: "Steps to reproduce", state: "closed", user: { login: "reporter" } },
      })
    );
    expect(ghPayload?.platform).toBe("github");
    expect(ghPayload?.items).toHaveLength(2);
    expect(ghPayload?.items?.[1].authorBadge).toBe("MEMBER");
  });

  it("extracts Generic JSON-LD DiscussionForumPosting and Clipper structured payloads", async () => {
    const ldHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
      "@type": "DiscussionForumPosting",
      headline: "Best TypeScript ORM in 2026",
      author: { name: "Alex" },
      text: "Which ORM works best with SQLite?",
      comment: [{ author: { name: "Sam" }, text: "Drizzle ORM is fast and type-safe." }],
    })}</script></head><body></body></html>`;

    const ldDoc = await extractWebFromHtml(ldHtml, "https://example.org/thread/1", {
      archiveImages: false,
    });
    expect(extractWebMeta(ldDoc!.mediaMeta)?.kind).toBe("forum");
    expect(ldDoc!.sections).toHaveLength(2);

    const clipDoc = await extractWebFromStructuredClip(
      {
        platform: "facebook",
        kind: "social",
        title: "Bài chia sẻ kỹ thuật",
        author: "Minh",
        items: [
          { role: "op", author: "Minh", text: "Nội dung bài chính" },
          { role: "comment", author: "Lan", text: "Bình luận rất hay!" },
        ],
      },
      "https://www.facebook.com/posts/1",
      { archiveImages: false }
    );
    expect(extractWebMeta(clipDoc.mediaMeta)?.captureSource).toBe("clipper");
    expect(clipDoc.sections).toHaveLength(2);
  });
});
