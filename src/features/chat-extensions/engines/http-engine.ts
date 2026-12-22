import { fetchExternalWithPinnedDns } from "@/lib/security/safe-fetch";
import { validateExternalUrlSyntax } from "@/lib/security/url-guard";
import { isLocalStdioMcpAllowed } from "@/lib/security/local-tools";
import { secretResolver } from "../secrets-service";
import type { CustomToolSpec, Scope } from "../schemas";
import { render, select } from "./template";

type Config = Extract<CustomToolSpec, { kind: "http" }>["config"];
export async function runHttp(config: Config, data: unknown, ctx: Scope, mock = false) {
  // Only allow substitutions after the authority. Never re-interpret input as a secret token.
  if (/^https?:\/\/[^/?#]*\{\{/.test(config.url)) throw new Error("Static host required");
  if (!URL.canParse(config.url)) throw new Error("Invalid HTTP URL");
  const origin = new URL(config.url);
  if (origin.username || origin.password || !config.allowedDomains.includes(origin.hostname))
    throw new Error("Domain not allowed");
  const local = process.env.PAGEWISE_ALLOW_LOCAL_HTTP === "1" && isLocalStdioMcpAllowed()
    && ["localhost","127.0.0.1","[::1]"].includes(origin.hostname);
  if (!local) validateExternalUrlSyntax(origin.href);
  const vault = secretResolver(ctx, origin.hostname);
  const fill = (text: string) => render(text, data, mock ? () => "[MOCK]" : vault.resolve);
  const headers: Record<string,string> = {};
  for (const [key, value] of Object.entries(config.headers)) {
    if (!/^[\w-]+$/.test(key) || /^(host|connection|transfer-encoding|content-length|upgrade|proxy-.*)$/i.test(key))
      throw new Error("Forbidden header");
    headers[key] = fill(value);
  }
  try {
    const url = new URL(fill(config.url));
    if (url.origin !== origin.origin || url.username || url.password) throw new Error();
    for (const [key, value] of Object.entries(config.query)) url.searchParams.set(key, fill(value));
    const options = { method: config.method, headers, signal: AbortSignal.timeout(config.timeoutMs ?? 10000),
      body: config.method !== "GET" && config.body ? fill(config.body) : undefined, maxResponseBytes: 512 * 1024 };
    if (mock) return { mock: true, result: config.jsonPath ? select(config.mock, config.jsonPath) : config.mock ?? {} };
    const { response } = await fetchExternalWithPinnedDns(url.href, { ...options, loopback: local });
    if (!response.ok) throw new Error();
    const text = vault.redact(await response.text());
    let result: unknown;
    try { result = JSON.parse(text); } catch { result = text; }
    const selected = config.jsonPath ? select(result, config.jsonPath) : result;
    return JSON.parse(vault.redact(JSON.stringify(selected))) as unknown;
  } catch {
    throw new Error("HTTP request or response selection failed");
  }
}
