import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Page } from "playwright-core";
import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";
import { ApiError } from "@/shared/api/route-handler";
import { routePublicPage } from "./render-network";

let active = 0;

async function launchBrowser() {
  const { chromium } = await import("playwright-core");
  const executablePath = process.env.PAGEWISE_CHROMIUM_PATH || undefined;
  const options = {
    executablePath,
    headless: true,
    chromiumSandbox: true,
    timeout: 10_000,
    env: Object.fromEntries(
      ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "SystemRoot", "USERPROFILE", "LOCALAPPDATA", "LANG"]
        .filter(key => process.env[key]).map(key => [key, process.env[key]!])
    ),
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--proxy-server=http://blocked.invalid:1", "--proxy-bypass-list=<-loopback>",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--disable-background-networking", "--disable-quic",
    ],
  };
  try {
    return await chromium.launch(options);
  } catch (error) {
    if (executablePath || process.platform !== "win32") throw error;
    try {
      return await chromium.launch({ ...options, channel: "msedge" });
    } catch {
      return chromium.launch({ ...options, channel: "chrome" });
    }
  }
}

// Wait for real content and a quiet interval, even on pages that keep polling.
// Scroll in bounded steps to trigger IntersectionObserver-based lazy sections.
async function waitForArticle(page: Page, pending: () => number, signal: AbortSignal) {
  const start = Date.now();
  let previous = "";
  let changed = start;
  let scrolls = 0;
  while (Date.now() - start < 8500) {
    await delay(250, undefined, { signal });
    const text = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('main, [role="main"], article') || document.body;
      const content = root?.innerText.trim() || "";
      return content.length <= 2048 ? content : content.slice(0, 1024) + content.slice(-1024);
    });
    if (previous !== text) {
      previous = text;
      changed = Date.now();
    }
    if (scrolls < 5 && Date.now() - start >= 400 * (scrolls + 1)) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.85));
      scrolls++;
      changed = Date.now();
    }
    const loading = !text || (text.length < 300 && /loading|đang tải|please wait|enable javascript/i.test(text));
    if (!loading && scrolls === 5 && !pending() && Date.now() - changed >= 800) return;
  }
}

export async function withDisposableBrowserPage<T>(
  signal: AbortSignal,
  contextOpts: Parameters<Browser["newContext"]>[0],
  run: (ctx: {
    context: Awaited<ReturnType<Browser["newContext"]>>;
    page: Awaited<ReturnType<Awaited<ReturnType<Browser["newContext"]>>["newPage"]>>;
  }) => Promise<T>
): Promise<{ result: T; launched: boolean }> {
  let browser: Browser | undefined;
  const close = () => browser?.close().catch(() => undefined);
  try {
    signal.throwIfAborted();
    browser = await launchBrowser();
    signal.addEventListener("abort", close, { once: true });
    signal.throwIfAborted();
    const context = await browser.newContext(contextOpts);
    const page = await context.newPage();
    context.on("page", (popup) => void popup.close().catch(() => undefined));
    return { result: await run({ context, page }), launched: true };
  } catch (err) {
    throw Object.assign(err instanceof Error ? err : new Error(String(err)), {
      _browserLaunched: Boolean(browser),
    });
  } finally {
    signal.removeEventListener("abort", close);
    await close();
  }
}

export async function renderPage(
  url: URL, html: Buffer, headers: Headers, locale: "vi" | "en", parent?: AbortSignal
) {
  const messages = locale === "vi" ? viCommon : enCommon;
  if (process.env.PAGEWISE_URL_RENDER === "0") throw new ApiError(422, messages.importUrlNoBrowser);
  if (active >= 2) throw new ApiError(503, messages.importUrlBrowserBusy);
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(20_000), ...(parent ? [parent] : [])]);
  active++;
  try {
    const { result } = await withDisposableBrowserPage(
      signal,
      {
        serviceWorkers: "block",
        acceptDownloads: false,
        offline: true,
        locale,
        viewport: { width: 1366, height: 960 },
      },
      async ({ page }) => {
        const pending = await routePublicPage(page, url, html, headers, locale, signal);
        await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 10_000 });
        await waitForArticle(page, pending, signal);
        const currentUrl = page.url();
        if (currentUrl.startsWith("chrome-error://") || currentUrl.startsWith("edge-error://")) {
          throw new ApiError(422, messages.importUrlRenderError);
        }
        const snapshot = await page.evaluate(() => {
          if (
            document.getElementById("main-frame-error") ||
            document.body?.classList.contains("neterror") ||
            /^(?:hmmm… can't reach this page|this site can't be reached|this page isn't working)$/i.test(
              (document.title || "").trim()
            )
          ) {
            return "__PW_BROWSER_ERROR__";
          }
          const root = document.documentElement.cloneNode(true) as HTMLElement;
          const live = document.body.querySelectorAll("*");
          const copy = root.querySelectorAll("body *");
          const embedHostRe =
            /(?:facebook\.com\/plugins\/(?:video|post)\.php|youtube(?:-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/|tiktok\.com\/embed\/|instagram\.com\/(?:p|reel|tv)\/[^/]+\/embed|player\.bilibili\.com\/player\.html|loom\.com\/embed\/|dailymotion\.com|streamable\.com\/e\/)/i;

          for (let i = 0; i < live.length; i++) {
            const liveEl = live[i];
            const copyEl = copy[i];
            if (!copyEl) continue;
            const style = getComputedStyle(liveEl);
            if (style.display === "none" || style.visibility === "hidden") {
              copyEl.remove();
              continue;
            }
            const tag = liveEl.tagName.toLowerCase();
            if (tag === "img") {
              const img = liveEl as HTMLImageElement;
              if (img.currentSrc && !copyEl.getAttribute("src")) {
                copyEl.setAttribute("src", img.currentSrc);
              }
            } else if (tag === "video") {
              const vid = liveEl as HTMLVideoElement;
              const src =
                vid.currentSrc ||
                vid.getAttribute("src") ||
                vid.querySelector("source[src]")?.getAttribute("src") ||
                "";
              const poster = vid.getAttribute("poster") || "";
              const rect = vid.getBoundingClientRect();
              if (src && /^https?:\/\//i.test(src)) {
                const marker = document.createElement("div");
                marker.setAttribute("data-pw-video", "1");
                marker.setAttribute("data-src", src);
                if (poster) marker.setAttribute("data-poster", poster);
                if (rect.width > 0) marker.setAttribute("data-width", String(Math.round(rect.width)));
                if (rect.height > 0) marker.setAttribute("data-height", String(Math.round(rect.height)));
                copyEl.replaceWith(marker);
              }
            } else if (tag === "iframe") {
              const iframeSrc = liveEl.getAttribute("src") || "";
              if (iframeSrc && embedHostRe.test(iframeSrc)) {
                const rect = liveEl.getBoundingClientRect();
                const marker = document.createElement("div");
                marker.setAttribute("data-pw-video", "1");
                marker.setAttribute("data-embed-url", iframeSrc);
                if (rect.width > 0) marker.setAttribute("data-width", String(Math.round(rect.width)));
                if (rect.height > 0) marker.setAttribute("data-height", String(Math.round(rect.height)));
                copyEl.replaceWith(marker);
              }
            }
          }
          for (const el of root.querySelectorAll("script, noscript, style, iframe, template, object, embed")) el.remove();
          const markup = root.outerHTML;
          return markup.length <= 10 * 1024 * 1024 ? markup : null;
        });
        signal.throwIfAborted();
        if (snapshot === "__PW_BROWSER_ERROR__") {
          throw new ApiError(422, messages.importUrlRenderError);
        }
        if (snapshot === null || Buffer.byteLength(snapshot) > 10 * 1024 * 1024) {
          throw new ApiError(413, messages.importUrlLarge);
        }
        return Buffer.from(snapshot);
      }
    );
    return result;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
      throw new ApiError(408, messages.importUrlTimeout);
    }
    const launched = Boolean((error as { _browserLaunched?: boolean } | null)?._browserLaunched);
    throw new ApiError(422, launched ? messages.importUrlRenderError : messages.importUrlNoBrowser);
  } finally {
    stop.abort();
    active--;
  }
}
