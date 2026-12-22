import type { Browser } from "playwright-core";
import { cleanCueText, parseTimestampToSeconds, type TranscriptCue } from "@/lib/adapters/subtitles";
import { launchBrowser } from "./render-page";

let active = 0;
const panelPaths = new Set(["/youtubei/v1/get_panel", "/youtubei/v1/get_transcript", "/youtubei/v1/next"]);

// Some videos expose captions in Show transcript while the timedtext URL returns HTTP 200 with no body.
// Use a disposable, signed-out context. No media, third-party hosts, downloads or user cookies.
export async function readPublicTranscript(videoId: string, parent?: AbortSignal): Promise<TranscriptCue[]> {
  if (process.env.PAGEWISE_URL_RENDER === "0" || active >= 2 || !/^[\w-]{11}$/.test(videoId)) return [];
  const url = new URL("https://www.youtube.com/watch?v=" + videoId + "&hl=en");
  const signal = AbortSignal.any([AbortSignal.timeout(35000), ...(parent ? [parent] : [])]);
  let browser: Browser | undefined;
  const close = () => browser?.close().catch(() => undefined);
  active++;
  try {
    signal.throwIfAborted();
    browser = await launchBrowser();
    signal.addEventListener("abort", close, { once: true });
    signal.throwIfAborted();
    const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: false, locale: "en-US" });
    const page = await context.newPage();
    context.on("page", popup => void popup.close().catch(() => undefined));
    await context.routeWebSocket("**/*", socket => socket.close());
    let count = 0;
    await context.route("**/*", async route => {
      const req = route.request();
      const target = new URL(req.url());
      const allowed = target.origin === url.origin && !target.username && !target.password && (
        (req.method() === "GET" && req.isNavigationRequest() && req.frame() === page.mainFrame() && target.href === url.href)
        || (req.method() === "GET" && ["script", "stylesheet"].includes(req.resourceType()) && target.pathname.startsWith("/s/"))
        || (req.method() === "POST" && panelPaths.has(target.pathname))
      );
      if (!allowed || ++count > 120 || signal.aborted) return route.abort().catch(() => undefined);
      // Do not automatically follow redirects outside the allowlist.
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 12000 });
        if (!response.ok()) return await route.abort();
        await route.fulfill({ response });
      } catch {
        await route.abort().catch(() => undefined);
      }
    });
    await page.goto(url.href, { waitUntil: "commit", timeout: 12000 });
    const show = page.getByRole("button", { name: /show transcript/i }).first();
    if (!await show.isVisible()) {
      await page.locator("#description-inline-expander #expand, #description #expand").first()
        .click({ timeout: 15000 }).catch(() => undefined);
    }
    await show.click({ timeout: 7000 });
    const rows = page.locator("transcript-segment-view-model, ytd-transcript-segment-renderer");
    await rows.first().waitFor({ state: "attached", timeout: 8000 });
    // Allow the panel to finish mounting on long lectures.
    let previous = 0;
    for (let i = 0; i < 6; i++) {
      const count = await rows.count();
      if (count === previous) break;
      previous = count;
      await page.waitForTimeout(350);
    }
    const values = await rows.evaluateAll(nodes => nodes.map(node => ({
      stamp: node.querySelector(".ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp")?.textContent?.trim(),
      text: node.querySelector(".ytAttributedStringHost, .segment-text")?.textContent?.trim(),
    })));
    const cues: TranscriptCue[] = [];
    for (const { stamp, text } of values) {
      if (!stamp || !text || !/^(?:\d+:)?\d+:[0-5]\d$/.test(stamp)) continue;
      const startSeconds = parseTimestampToSeconds(stamp);
      const prev = cues.at(-1);
      if (prev && startSeconds > prev.startSeconds) prev.endSeconds = Math.min(startSeconds, prev.startSeconds + 15);
      cues.push({ startSeconds, endSeconds: startSeconds + 5, text: cleanCueText(text) });
    }
    return cues;
  } catch {
    parent?.throwIfAborted();
    return [];
  } finally {
    signal.removeEventListener("abort", close);
    await close();
    active--;
  }
}
