import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  detectWebUrlInfo,
  extractWebMeta,
  isAllowedVideoEmbedUrl,
  webExtractorRegistry,
} from "@/core";
import { getDb, resetDbForTests, schema } from "@/db";
import { importLibraryUrl, importUrlSchema } from "@/features/library/server";
import {
  ensureWebExtractorsRegistered,
  extractWebFromHtml,
  extractWebFromStructuredClip,
} from "@/lib/adapters/web";
import { globalForumApiExtractorPlugin } from "@/lib/adapters/web/extractors/forum-global-api";
import { mediaEmbedExtractorPlugin } from "@/lib/adapters/web/extractors/media-embed";
import { otherSocialExtractorPlugin } from "@/lib/adapters/web/extractors/social-other";
import type { WebExtractContext } from "@/lib/adapters/web/types";
import * as network from "@/lib/security/safe-fetch";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

function makeCtx(
  fetchJson?: (url: string, headers?: Record<string, string>) => Promise<unknown>
): WebExtractContext {
  return {
    maxComments: 50,
    maxForumPages: 1,
    locale: "vi",
    fetchHtml: async () => null,
    fetchJson: (fetchJson as WebExtractContext["fetchJson"]) || (async () => null),
  };
}

describe("Smart URL Detection & Safe Video Embed Allowlist", () => {
  it("classifies social, video, academic, forum, and direct media/code URLs accurately", () => {
    expect(detectWebUrlInfo("https://www.facebook.com/reel/123456789")).toMatchObject({
      platform: "facebook",
      kind: "media",
      subtype: "reel",
      isVideo: true,
    });
    expect(detectWebUrlInfo("https://fb.watch/abc123/")).toMatchObject({
      platform: "facebook",
      kind: "media",
      isVideo: true,
    });
    expect(detectWebUrlInfo("https://www.facebook.com/groups/ai/posts/999")).toMatchObject({
      platform: "facebook",
      kind: "social",
      subtype: "post",
    });
    expect(detectWebUrlInfo("https://x.com/user/status/12345")).toMatchObject({
      platform: "x",
      kind: "social",
    });
    expect(detectWebUrlInfo("https://www.tiktok.com/@creator/video/7123456789")).toMatchObject({
      platform: "tiktok",
      kind: "media",
      isVideo: true,
    });
    expect(detectWebUrlInfo("https://arxiv.org/abs/2401.12345")).toMatchObject({
      platform: "arxiv",
      kind: "docs",
    });
    expect(detectWebUrlInfo("https://cdn.example.com/photo.webp")).toMatchObject({
      isDirectFile: true,
      directFileKind: "image",
      kind: "media",
    });
    expect(detectWebUrlInfo("https://cdn.example.com/lecture.mp4")).toMatchObject({
      isDirectFile: true,
      directFileKind: "video",
      isVideo: true,
    });
    expect(detectWebUrlInfo("https://example.com/feed.xml")).toMatchObject({
      isDirectFile: true,
      directFileKind: "feed",
    });
    expect(detectWebUrlInfo("not a url")).toBeNull();
    expect(detectWebUrlInfo("javascript:alert(1)")).toBeNull();
  });

  it("strictly allowlists official HTTPS video embed URLs and rejects unsafe origins", () => {
    expect(
      isAllowedVideoEmbedUrl("https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Ffb.watch%2Fabc")
    ).toBe(true);
    expect(isAllowedVideoEmbedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe(true);
    expect(isAllowedVideoEmbedUrl("https://player.vimeo.com/video/123456789")).toBe(true);
    expect(isAllowedVideoEmbedUrl("https://www.tiktok.com/embed/v2/7123456789")).toBe(true);
    expect(isAllowedVideoEmbedUrl("https://www.instagram.com/reel/Cx12345/embed/")).toBe(true);
    expect(isAllowedVideoEmbedUrl("https://player.bilibili.com/player.html?bvid=BV1xx411c7mD")).toBe(true);

    // Reject non-allowlisted, HTTP, credentials, and arbitrary paths on allowlisted domains
    expect(isAllowedVideoEmbedUrl("http://www.facebook.com/plugins/video.php?href=a")).toBe(false);
    expect(isAllowedVideoEmbedUrl("https://www.facebook.com/login.php")).toBe(false);
    expect(isAllowedVideoEmbedUrl("https://evil.example/plugins/video.php")).toBe(false);
    expect(isAllowedVideoEmbedUrl("https://user:pass@player.vimeo.com/video/123")).toBe(false);
    expect(isAllowedVideoEmbedUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("Facebook Smart Post, Multi-Photo & Video Extraction", () => {
  it("extracts multi-photo gallery, HD video stream + embed fallback, shared link, quote, stats & hashtags from Facebook embedded JSON", async () => {
    ensureWebExtractorsRegistered();
    expect(webExtractorRegistry.has("web.media.embed")).toBe(true);

    const relayJson = JSON.stringify({
      comet_sections: {
        content: {
          story: {
            message: {
              text: "Hướng dẫn học RAG thực chiến cực chi tiết!\nXem tài liệu: https://docs.example.com/rag #RAG #AI",
            },
          },
        },
      },
      actors: [{ __typename: "User", name: "Trần Minh Khoa" }],
      group: { name: "Kỹ sư AI Việt Nam" },
      creation_time: 1735000000,
      reaction_count: { count: 420 },
      total_comment_count: 35,
      share_count: { count: 88 },
      browser_native_hd_url: "https://video.xx.fbcdn.net/v/t42/demo_hd.mp4",
      preferred_thumbnail: { image: { uri: "https://scontent.xx.fbcdn.net/v/poster_100001_n.jpg" } },
      original_width: 1280,
      original_height: 720,
      all_subattachments: {
        nodes: [
          {
            media: {
              accessibility_caption: "Sơ đồ kiến trúc Hybrid Search",
              photo_image: {
                uri: "https://scontent.xx.fbcdn.net/v/1111111_n.jpg",
                width: 1200,
                height: 800,
              },
            },
          },
          {
            media: {
              accessibility_caption: "Bảng benchmark Recall@5",
              photo_image: {
                uri: "https://scontent.xx.fbcdn.net/v/2222222_n.jpg",
                width: 1200,
                height: 800,
              },
            },
          },
          {
            // Tiny avatar must be filtered out
            media: {
              photo_image: {
                uri: "https://scontent.xx.fbcdn.net/v/p50x50/avatar.jpg",
                width: 50,
                height: 50,
              },
            },
          },
        ],
      },
      story_attachment: {
        title_with_entities: { text: "Hybrid RAG Architecture Guide" },
        url: "https://docs.example.com/rag",
      },
      attached_story: {
        actors: [{ name: "OpenAI Research" }],
        message: { text: "Original benchmark notes on dense vs sparse retrieval." },
      },
    });

    const fbHtml = `<!doctype html><html><head><title>Trần Minh Khoa | Facebook</title></head><body>
      <script type="application/json">${relayJson}</script>
    </body></html>`;

    const parsed = await extractWebFromHtml(
      fbHtml,
      "https://www.facebook.com/groups/aivn/posts/987654321/",
      { archiveImages: false, locale: "vi" }
    );
    expect(parsed).not.toBeNull();
    const meta = extractWebMeta(parsed!.mediaMeta);
    expect(meta?.platform).toBe("facebook");
    expect(meta?.groupName).toBe("Kỹ sư AI Việt Nam");
    expect(meta?.hasVideo).toBe(true);
    expect(meta?.imageCount).toBe(2);
    expect(meta?.stats).toMatchObject({ likes: 420, comments: 35, shares: 88 });

    const op = meta?.sectionMeta?.[0];
    expect(op?.mediaItems).toHaveLength(2);
    expect(op?.mediaItems?.[0].caption).toBe("Sơ đồ kiến trúc Hybrid Search");
    expect(op?.videos).toHaveLength(1);
    expect(op?.videos?.[0]).toMatchObject({
      kind: "native",
      src: "https://video.xx.fbcdn.net/v/t42/demo_hd.mp4",
      provider: "facebook",
      aspectRatio: "16:9",
    });
    expect(isAllowedVideoEmbedUrl(op?.videos?.[0].embedUrl)).toBe(true);
    expect(op?.sharedLink?.url).toBe("https://docs.example.com/rag");
    expect(op?.quotedPost?.author).toBe("OpenAI Research");
    expect(op?.hashtags).toEqual(["RAG", "AI"]);
    expect(parsed!.sections[0].content).toContain('class="pw-hashtag"');
  });

  it("extracts vertical 9:16 Facebook Reel embed player even from a minimal HTML shell", async () => {
    const html = `<!doctype html><html><head>
      <meta property="og:title" content="Mẹo ghi chú thông minh" />
      <meta property="og:image" content="https://scontent.xx.fbcdn.net/v/reel_poster.jpg" />
    </head><body></body></html>`;

    const parsed = await extractWebFromHtml(html, "https://www.facebook.com/reel/555666777/", {
      archiveImages: false,
      locale: "vi",
    });
    expect(parsed).not.toBeNull();
    const meta = extractWebMeta(parsed!.mediaMeta);
    expect(meta?.kind).toBe("media");
    expect(meta?.hasVideo).toBe(true);
    expect(meta?.sectionMeta?.[0].videos?.[0]).toMatchObject({
      kind: "embed",
      provider: "facebook",
      aspectRatio: "9:16",
    });
    expect(meta?.sectionMeta?.[0].videos?.[0].embedUrl).toContain("facebook.com/plugins/video.php");
  });
});

describe("Universal Multi-Image & Video Platform Extractors", () => {
  it("extracts X/Twitter multi-photo gallery, MP4 video & quote post via FxTwitter API", async () => {
    const payload = await otherSocialExtractorPlugin.fetchStructured!(
      new URL("https://x.com/dev_team/status/1888888888"),
      makeCtx(async () => ({
        code: 200,
        tweet: {
          text: "Launching our multi-image reader! #PageWise",
          author: { name: "Dev Team", screen_name: "dev_team" },
          likes: 512,
          retweets: 90,
          replies: 14,
          media: {
            photos: [
              { url: "https://pbs.twimg.com/media/img1.jpg", altText: "Screenshot 1", width: 1200, height: 800 },
              { url: "https://pbs.twimg.com/media/img2.jpg", altText: "Screenshot 2", width: 1200, height: 800 },
              { url: "https://pbs.twimg.com/media/img3.jpg", altText: "Screenshot 3", width: 1200, height: 800 },
            ],
            videos: [
              { url: "https://video.twimg.com/ext_tw_video/demo.mp4", thumbnail_url: "https://pbs.twimg.com/thumb.jpg", width: 1280, height: 720, duration: 42 },
            ],
          },
          quote: {
            text: "We needed better multi-photo support!",
            author: { name: "Alice", screen_name: "alice" },
          },
        },
      }))
    );
    expect(payload?.platform).toBe("x");
    expect(payload?.items?.[0].mediaItems).toHaveLength(3);
    expect(payload?.items?.[0].videos?.[0].src).toBe("https://video.twimg.com/ext_tw_video/demo.mp4");
    expect(payload?.items?.[0].quotedPost?.authorHandle).toBe("@alice");
    expect(payload?.items?.[0].hashtags).toEqual(["PageWise"]);
  });

  it("extracts Reddit multi-image galleries (gallery_data + media_metadata) and v.redd.it videos", async () => {
    const payload = await globalForumApiExtractorPlugin.fetchStructured!(
      new URL("https://www.reddit.com/r/photography/comments/gal99/trip/"),
      makeCtx(async () => [
        {
          data: {
            children: [
              {
                data: {
                  id: "gal99",
                  title: "Autumn Photo Album",
                  author: "photog",
                  subreddit_name_prefixed: "r/photography",
                  score: 880,
                  is_gallery: true,
                  gallery_data: {
                    items: [
                      { media_id: "m1", caption: "Morning mist" },
                      { media_id: "m2", caption: "Golden sunset" },
                    ],
                  },
                  media_metadata: {
                    m1: { s: { u: "https://i.redd.it/photo1.jpg?a=1&amp;b=2", x: 1600, y: 1000 } },
                    m2: { s: { u: "https://i.redd.it/photo2.jpg", x: 1600, y: 1000 } },
                  },
                  secure_media: {
                    reddit_video: {
                      fallback_url: "https://v.redd.it/clip99/DASH_720.mp4",
                      width: 1280,
                      height: 720,
                      duration: 18,
                    },
                  },
                },
              },
            ],
          },
        },
        { data: { children: [] } },
      ])
    );
    expect(payload?.items?.[0].mediaItems).toHaveLength(2);
    expect(payload?.items?.[0].mediaItems?.[0]).toMatchObject({
      src: "https://i.redd.it/photo1.jpg?a=1&b=2",
      caption: "Morning mist",
    });
    expect(payload?.items?.[0].videos?.[0].src).toBe("https://v.redd.it/clip99/DASH_720.mp4");
  });

  it("extracts TikTok, Vimeo, arXiv, RSS feeds, and generic embedded videos cleanly", async () => {
    const tiktok = await otherSocialExtractorPlugin.fetchStructured!(
      new URL("https://www.tiktok.com/@teacher/video/73000000001"),
      makeCtx(async () => ({
        title: "Quick calculus trick #math",
        author_name: "Math Teacher",
        author_unique_id: "teacher",
        thumbnail_url: "https://p16.tiktokcdn.com/thumb.jpg",
        embed_product_id: "73000000001",
      }))
    );
    expect(tiktok?.platform).toBe("tiktok");
    expect(tiktok?.items?.[0].videos?.[0]).toMatchObject({
      embedUrl: "https://www.tiktok.com/embed/v2/73000000001",
      aspectRatio: "9:16",
    });

    const vimeo = await mediaEmbedExtractorPlugin.fetchStructured!(
      new URL("https://vimeo.com/987654321"),
      makeCtx(async () => ({
        title: "Design Systems Talk",
        author_name: "Studio",
        description: "Deep dive into tokens.",
        video_id: 987654321,
        width: 1920,
        height: 1080,
      }))
    );
    expect(vimeo?.platform).toBe("vimeo");
    expect(vimeo?.videos?.[0].embedUrl).toBe("https://player.vimeo.com/video/987654321");

    const arxivDoc = await extractWebFromHtml(
      `<html><head>
        <meta name="citation_title" content="Attention Is All You Need" />
        <meta name="citation_author" content="Ashish Vaswani" />
        <meta name="citation_pdf_url" content="https://arxiv.org/pdf/1706.03762.pdf" />
      </head><body><blockquote class="abstract">Abstract: We propose the Transformer.</blockquote></body></html>`,
      "https://arxiv.org/abs/1706.03762",
      { archiveImages: false }
    );
    expect(extractWebMeta(arxivDoc!.mediaMeta)?.platform).toBe("arxiv");
    expect(arxivDoc!.sections[0].content).toContain("https://arxiv.org/pdf/1706.03762.pdf");

    const genericVideoDoc = await extractWebFromHtml(
      `<html><body><article><h1>Lecture</h1><p>Watch below:</p>
        <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
        <video src="https://cdn.example.com/demo.mp4" poster="https://cdn.example.com/poster.jpg"></video>
        <audio src="https://cdn.example.com/podcast.mp3" title="Episode 1"></audio>
      </article></body></html>`,
      "https://blog.example.com/lecture",
      { archiveImages: false }
    );
    const gMeta = extractWebMeta(genericVideoDoc!.mediaMeta);
    expect(gMeta?.hasVideo).toBe(true);
    expect(gMeta?.videos).toHaveLength(2);
    expect(gMeta?.audios).toHaveLength(1);

    const rssDoc = await extractWebFromHtml(
      `<?xml version="1.0"?><rss version="2.0"><channel><title>Tech Feed</title>
        <item><title>First Post</title><link>https://tech.example/1</link><description>Hello RSS world</description></item>
      </channel></rss>`,
      "https://tech.example/feed.xml",
      { archiveImages: false }
    );
    expect(rssDoc?.title).toBe("Tech Feed");
    expect(rssDoc?.sections[0].content).toContain("Hello RSS world");
  });

  it("preserves videos and multi-image arrays in Clipper structured captures", async () => {
    const clip = await extractWebFromStructuredClip(
      {
        platform: "facebook",
        kind: "social",
        title: "Private group video post",
        items: [
          {
            role: "op",
            author: "Admin",
            text: "Xem video hướng dẫn #study",
            mediaUrls: ["https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg"],
            videos: [
              {
                kind: "embed",
                embedUrl: "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Ffb.watch%2Fxyz",
                provider: "facebook",
                aspectRatio: "16:9",
              },
            ],
          },
        ],
      },
      "https://www.facebook.com/groups/private/posts/1",
      { archiveImages: false }
    );
    const meta = extractWebMeta(clip.mediaMeta);
    expect(meta?.hasVideo).toBe(true);
    expect(meta?.imageCount).toBe(2);
    expect(meta?.sectionMeta?.[0].videos).toHaveLength(1);
    expect(meta?.sectionMeta?.[0].mediaItems).toHaveLength(2);
  });
});

describe("Direct Remote Media & Facebook Fallback URL Import", () => {
  let dir: string;
  beforeEach(() => {
    vi.stubEnv("PAGEWISE_URL_RENDER", "0");
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-smart-url-"));
    vi.stubEnv("PAGEWISE_DATA_DIR", dir);
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("imports direct remote MP4 video and valid PNG image URLs cleanly", async () => {
    const vidRes = await importLibraryUrl(
      importUrlSchema.parse({ url: "https://cdn.example.com/course/intro.mp4" }),
      "vi"
    );
    expect(vidRes.fileType).toBe("html");
    const vidDoc = getDb().select().from(schema.documents).all().find((d) => d.id === vidRes.id)!;
    const vidMeta = extractWebMeta(JSON.parse(vidDoc.mediaMetaJson || "{}"));
    expect(vidMeta?.kind).toBe("media");
    expect(vidMeta?.videos?.[0].src).toBe("https://cdn.example.com/course/intro.mp4");

    vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue({
      url: new URL("https://cdn.example.com/diagram.png"),
      response: new Response(new Uint8Array(TINY_PNG), {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    });
    const imgRes = await importLibraryUrl(
      importUrlSchema.parse({ url: "https://cdn.example.com/diagram.png" }),
      "vi"
    );
    expect(imgRes.fileType).toBe("image");
  });

  it("falls back to Facebook official embed player on blocked Facebook video URLs, and reports guided login error for private posts", async () => {
    vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue({
      url: new URL("https://www.facebook.com/watch/?v=123456789"),
      response: new Response("Login required", { status: 403, headers: { "content-type": "text/html" } }),
    });
    const videoDoc = await importLibraryUrl(
      importUrlSchema.parse({ url: "https://www.facebook.com/watch/?v=123456789" }),
      "vi"
    );
    expect(videoDoc.id).toBeTruthy();
    const row = getDb().select().from(schema.documents).get()!;
    const meta = extractWebMeta(JSON.parse(row.mediaMetaJson || "{}"));
    expect(meta?.hasVideo).toBe(true);
    expect(meta?.sectionMeta?.[0].videos?.[0].embedUrl).toContain("facebook.com/plugins/video.php");

    vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue({
      url: new URL("https://www.facebook.com/groups/secret/posts/555"),
      response: new Response("Login required", { status: 403, headers: { "content-type": "text/html" } }),
    });
    await expect(
      importLibraryUrl(importUrlSchema.parse({ url: "https://www.facebook.com/groups/secret/posts/555" }), "vi")
    ).rejects.toMatchObject({ status: 422, code: "FACEBOOK_LOGIN_REQUIRED" });
  });

  it("anchors Facebook Reel extraction on target ID, ignores recommended reels & sidebar thumbnails, respects embeddable:false, and parses og:title stats", async () => {
    const reelHtml = `<!doctype html><html><head>
      <title>Facebook</title>
      <meta property="og:title" content="11K lượt xem · 98 cảm xúc | Vọc vạch chút xem có ứng dụng được gì không | Dương Xuân Điệp" />
      <meta property="og:description" content="Vọc vạch chút xem có ứng dụng được gì không" />
      <script>
        {"short_form_video_context":{"video":{"id":"1781684333627712","first_frame_thumbnail":"https:\\/\\/scontent.fsgn2-8.fna.fbcdn.net\\/v\\/t15.5256-10\\/111111_n.jpg","playable_duration_in_ms":105901,"embeddable":false,"seo_llm_content":{"title":"Khám Phá Thành Phố Vinh 3D"}},"shareable_url":"https:\\/\\/www.facebook.com\\/reel\\/1781684333627712","playback_video":{"aspect_ratio":1.7777778,"height":1080,"width":1920,"browser_native_hd_url":"https:\\/\\/video.fsgn2-3.fna.fbcdn.net\\/v\\/target_hd.mp4"},"video_owner":{"name":"Dương Xuân Điệp"}}}
      </script>
      <script>
        {"message":{"text":"Unrelated recommended next reel text that is much longer and should never overwrite the target reel caption."},"photo_image":{"uri":"https:\\/\\/scontent.fsgn2-9.fna.fbcdn.net\\/v\\/t15.5256-10\\/999999_n.jpg","width":720,"height":1280}}
      </script>
    </head><body></body></html>`;

    const parsed = await extractWebFromHtml(
      reelHtml,
      "https://www.facebook.com/reel/1781684333627712/?rdid=abc&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2Fv%2F1Dsbk6UwG5%2F",
      { archiveImages: false, locale: "vi" }
    );
    expect(parsed).toBeTruthy();
    expect(parsed!.title).toBe("Khám Phá Thành Phố Vinh 3D");
    expect(parsed!.author).toBe("Dương Xuân Điệp");
    expect(parsed!.sections[0].plainText).toContain("Vọc vạch chút");
    expect(parsed!.sections[0].plainText).not.toContain("Unrelated recommended next reel");

    const meta = extractWebMeta(parsed!.mediaMeta);
    expect(meta?.kind).toBe("media");
    expect(meta?.stats?.views).toBe(11000);
    expect(meta?.stats?.likes).toBe(98);
    expect(meta?.imageCount).toBeUndefined();
    const vid = meta?.sectionMeta?.[0].videos?.[0];
    expect(vid?.kind).toBe("native");
    expect(vid?.src).toBe("https://video.fsgn2-3.fna.fbcdn.net/v/target_hd.mp4");
    expect(vid?.embedUrl).toBeUndefined();
    expect(vid?.aspectRatio).toBe("16:9");
    expect(vid?.durationSeconds).toBe(106);
    expect(vid?.poster).toContain("111111_n.jpg");
  });

  it("does not duplicate main Facebook post as quotedPost when attached_story is null and avoids author-only og:title", async () => {
    const postHtml = `<!doctype html><html><head>
      <title>Nguyễn Tất Kiểm - 2027 rồi, ngừng đốt $$$ vào tool AI đi....</title>
      <meta property="og:title" content="Nguyễn Tất Kiểm" />
      <meta property="og:description" content="2027 rồi, ngừng đốt $$$ vào tool AI đi." />
      <script>
        {"attached_story":null,"comet_sections":{"content":{"story":{"actors":[{"name":"Nguyễn Tất Kiểm"}],"message":{"text":"2027 rồi, ngừng đốt $$$ vào tool AI đi. Tôi tìm nát 1.000+ repo GitHub."}}}},"reaction_count":{"count":719},"share_count":{"count":852}}
      </script>
    </head><body></body></html>`;

    const parsed = await extractWebFromHtml(
      postHtml,
      "https://www.facebook.com/nguyentatkiem/posts/pfbid123",
      { archiveImages: false, locale: "vi" }
    );
    expect(parsed).toBeTruthy();
    expect(parsed!.title).toContain("2027 rồi");
    expect(parsed!.author).toBe("Nguyễn Tất Kiểm");
    const meta = extractWebMeta(parsed!.mediaMeta);
    expect(meta?.sectionMeta?.[0].quotedPost).toBeUndefined();
    expect(meta?.stats?.likes).toBe(719);
    expect(meta?.stats?.shares).toBe(852);
  });

  it("sends Sec-Fetch navigation headers by default and normalizes zero-width chars in pasted URLs", async () => {
    const spy = vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue({
      url: new URL("https://example.org/post"),
      response: new Response("<html><body><main><h1>Clean</h1><p>Body text for testing navigation headers.</p></main></body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    });
    const parsedInput = importUrlSchema.parse({ url: "\u200B<https://example.org/post>\uFEFF" });
    expect(parsedInput.url).toBe("https://example.org/post");
    await importLibraryUrl(parsedInput, "vi");
    expect(spy).toHaveBeenCalledWith(
      "https://example.org/post",
      expect.objectContaining({
        headers: expect.objectContaining({
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
        }),
      }),
      6
    );
  });

  it("extracts Stack Overflow Q&A via Stack Exchange Public API v2.3 without hitting Cloudflare 403", async () => {
    const spy = vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockImplementation(async (rawUrl) => {
      const u = new URL(rawUrl);
      if (u.pathname.endsWith("/answers")) {
        return {
          url: u,
          response: Response.json({
            items: [
              {
                answer_id: 2,
                is_accepted: true,
                score: 5000,
                body: "<p>Branch prediction explains the speedup.</p>",
                owner: { display_name: "Mysticial" },
              },
            ],
          }),
        };
      }
      return {
        url: u,
        response: Response.json({
          items: [
            {
              question_id: 11227809,
              title: "Why is processing a sorted array faster?",
              body: "<p>Sorting makes the loop 6x faster.</p>",
              score: 27000,
              view_count: 2000000,
              tags: ["java", "c++"],
              owner: { display_name: "GManNickG" },
            },
          ],
        }),
      };
    });

    const res = await importLibraryUrl(
      importUrlSchema.parse({ url: "https://stackoverflow.com/questions/11227809/sorted-array" }),
      "en"
    );
    expect(res.title).toContain("sorted array");
    expect(res.totalUnits).toBe(2);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
