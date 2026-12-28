import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Page, Route } from "playwright-core";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";

const RESOURCE_TYPES = new Set(["script", "stylesheet", "fetch", "xhr"]);
const MAX_CONCURRENT_BROWSERS = 2;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
let activeBrowsers = 0;

function pickPolicyHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of [
    "content-type",
    "content-security-policy",
    "x-content-type-options",
    "access-control-allow-origin",
  ]) {
    const val = headers.get(key);
    if (val) result[key] = val;
  }
  return result;
}

async function launchIsolatedBrowser(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  const executablePath = process.env.PAGEWISE_CHROMIUM_PATH || undefined;
  const options = {
    executablePath,
    headless: true,
    chromiumSandbox: true,
    timeout: 5_000,
    env: Object.fromEntries(
      ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "SystemRoot", "USERPROFILE", "LOCALAPPDATA", "LANG"]
        .filter((key) => process.env[key])
        .map((key) => [key, process.env[key]!])
    ),
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--proxy-server=http://blocked.invalid:1",
      "--proxy-bypass-list=<-loopback>",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--disable-background-networking",
      "--disable-quic",
    ],
  };
  try {
    return await chromium.launch(options);
  } catch (err) {
    if (executablePath || process.platform !== "win32") throw err;
    return chromium.launch({ ...options, channel: "msedge" });
  }
}

async function installSafeRoutes(
  page: Page,
  url: URL,
  initialHtml: Buffer,
  initialHeaders: Headers,
  locale: "vi" | "en",
  signal: AbortSignal
): Promise<() => number> {
  let isInitial = true;
  let remaining = MAX_TOTAL_BYTES;
  let count = 0;
  let pending = 0;

  const serve = async (route: Route) => {
    const req = route.request();
    if (signal.aborted || req.method() !== "GET") return route.abort();
    if (isInitial && req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      isInitial = false;
      return route.fulfill({
        body: initialHtml,
        headers: {
          ...pickPolicyHeaders(initialHeaders),
          "content-type": "text/html; charset=utf-8",
        },
      });
    }
    if (
      req.isNavigationRequest() ||
      !RESOURCE_TYPES.has(req.resourceType()) ||
      ++count > 45 ||
      remaining <= 0
    ) {
      return route.abort();
    }
    const target = validateExternalUrlSyntax(req.url());
    if (target.username || target.password || (target.port && target.origin !== url.origin)) {
      return route.abort();
    }
    pending++;
    try {
      const { response } = await fetchExternalFollowingSafeRedirects(
        target.href,
        {
          headers: {
            "User-Agent": "PageWise-Research/2.0",
            "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
            Accept: req.headers().accept || "*/*",
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]),
          maxResponseBytes: Math.min(remaining, 3 * 1024 * 1024),
        },
        2
      );
      if (!response.ok || response.status === 206) return route.abort();
      const body = Buffer.from(await response.arrayBuffer());
      remaining -= body.length;
      if (remaining < 0 || signal.aborted) return route.abort();
      return route.fulfill({
        status: response.status,
        headers: pickPolicyHeaders(response.headers),
        body,
      });
    } finally {
      pending--;
    }
  };

  const context = page.context();
  await context.routeWebSocket("**/*", (socket) => socket.close());
  await context.route("**/*", async (route) => {
    try {
      await serve(route);
    } catch {
      await route.abort().catch(() => undefined);
    }
  });
  return () => pending;
}

/**
 * Safely renders a JS-heavy SPA page in a network-isolated headless browser
 * where every sub-request passes through PageWise's pinned-DNS SSRF guard.
 * Returns rendered HTML or null on timeout/unavailable browser.
 */
export async function renderSpaPageSafely(args: {
  url: URL;
  initialHtml: string;
  headers: Headers;
  locale: "vi" | "en";
  signal?: AbortSignal;
}): Promise<string | null> {
  if (process.env.PAGEWISE_URL_RENDER === "0" || process.env.VITEST === "true") {
    return null;
  }
  if (activeBrowsers >= MAX_CONCURRENT_BROWSERS) return null;

  const timeoutSignal = AbortSignal.timeout(9_500);
  const signal = args.signal
    ? AbortSignal.any([args.signal, timeoutSignal])
    : timeoutSignal;

  activeBrowsers++;
  let browser: Browser | undefined;
  const close = () => browser?.close().catch(() => undefined);

  try {
    signal.throwIfAborted();
    browser = await launchIsolatedBrowser();
    signal.addEventListener("abort", close, { once: true });

    const context = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
      offline: true,
      locale: args.locale,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    context.on("page", (popup) => void popup.close().catch(() => undefined));

    const pending = await installSafeRoutes(
      page,
      args.url,
      Buffer.from(args.initialHtml, "utf8"),
      args.headers,
      args.locale,
      signal
    );

    await page.goto(args.url.href, { waitUntil: "domcontentloaded", timeout: 5_000 });
    const start = Date.now();
    while (Date.now() - start < 4_500) {
      await delay(250, undefined, { signal });
      const textLen = await page.evaluate(() => {
        const root = document.querySelector('main, [role="main"], article') || document.body;
        return (root?.textContent || "").trim().length;
      });
      if (textLen >= 500 && pending() === 0) break;
    }

    return await page.content();
  } catch {
    return null;
  } finally {
    signal.removeEventListener("abort", close);
    await close();
    activeBrowsers--;
  }
}
