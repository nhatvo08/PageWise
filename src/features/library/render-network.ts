import type { Page, Route } from "playwright-core";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";

const RESOURCE_TYPES = new Set(["script", "stylesheet", "fetch", "xhr"]);
const MB = 1024 * 1024;

// Replay only end-to-end policy and content headers. Bodies are already decoded.
function responseHeaders(headers: Headers) {
  const result: Record<string, string> = {};
  for (const key of [
    "content-type", "content-security-policy", "x-content-type-options",
    "access-control-allow-origin", "access-control-allow-credentials", "cross-origin-resource-policy",
  ]) {
    const value = headers.get(key);
    if (value) result[key] = value;
  }
  return result;
}

export async function routePublicPage(
  page: Page, url: URL, html: Buffer, headers: Headers, locale: string, signal: AbortSignal
) {
  let initial = true;
  let remaining = 20 * MB;
  let count = 0;
  let pending = 0;
  const queue: Array<() => void> = [];

  async function serve(route: Route) {
    const request = route.request();
    if (signal.aborted || request.method() !== "GET") return route.abort();
    if (initial && request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      initial = false;
      return route.fulfill({
        body: html,
        headers: { ...responseHeaders(headers), "content-type": "text/html; charset=utf-8" },
      });
    }
    // Never let the browser connect directly, even for redirects or other frames.
    if (request.isNavigationRequest() || !RESOURCE_TYPES.has(request.resourceType())
      || ++count > 80 || remaining <= 0) return route.abort();
    const target = validateExternalUrlSyntax(request.url());
    if (target.username || target.password || (target.port && target.origin !== url.origin)) {
      return route.abort();
    }

    // Module-heavy apps request many chunks at once. Queue excess requests
    // instead of dropping a required dependency during the first burst.
    if (++pending > 8) await new Promise<void>(resolve => queue.push(resolve));
    try {
      if (signal.aborted || remaining <= 0) return route.abort();
      const { response } = await fetchExternalFollowingSafeRedirects(target.href, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7" : "en-US,en;q=0.9,vi;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
          Accept: request.headers().accept || "*/*",
          Referer: url.href,
          ...(request.headers().origin === url.origin ? { Origin: url.origin } : {}),
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
        maxResponseBytes: Math.min(remaining, 5 * MB),
      }, 3);
      if (!response.ok || response.status === 206) return route.abort();
      const body = Buffer.from(await response.arrayBuffer());
      remaining -= body.length;
      if (remaining < 0 || signal.aborted) return route.abort();
      return route.fulfill({ status: response.status, headers: responseHeaders(response.headers), body });
    } finally {
      pending--;
      queue.shift()?.();
    }
  }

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
