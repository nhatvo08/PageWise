import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecret, encryptSecret, maskApiKey } from "@/lib/crypto";
import { safeJsonParse } from "@/lib/utils";
import { normalizeDomainEntry } from "./quality";
import {
  DEFAULT_WEB_SEARCH_PUBLIC_CONFIG,
  EXTERNAL_SEARCH_PROVIDERS,
  webSearchPublicConfigSchema,
  webSearchUpdateSchema,
  type ExternalSearchApiProvider,
  type WebSearchApiSecrets,
  type WebSearchClientSettings,
  type WebSearchPublicConfig,
  type WebSearchRuntimeConfig,
  type WebSearchUpdateInput,
} from "./types";

export const WEB_SEARCH_CONFIG_KEY = "webSearchConfig";
export const WEB_SEARCH_SECRET_KEY = "webSearch.secret";

const EMPTY_SECRETS: WebSearchApiSecrets = {
  tavilyApiKey: "",
  braveApiKey: "",
  serperApiKey: "",
  exaApiKey: "",
};

function sanitizeDomainList(domains: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of domains) {
    const clean = normalizeDomainEntry(raw);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

function normalizeProviderOrder(
  input: ExternalSearchApiProvider[]
): ExternalSearchApiProvider[] {
  const unique = Array.from(new Set(input)).filter((p) =>
    EXTERNAL_SEARCH_PROVIDERS.includes(p)
  );
  for (const p of EXTERNAL_SEARCH_PROVIDERS) {
    if (!unique.includes(p)) unique.push(p);
  }
  return unique;
}

function readStoredPublicConfig(): WebSearchPublicConfig {
  try {
    const db = getDb();
    const row = db
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, WEB_SEARCH_CONFIG_KEY))
      .get();
    if (!row?.value) return { ...DEFAULT_WEB_SEARCH_PUBLIC_CONFIG };
    const raw = safeJsonParse<Record<string, unknown>>(row.value, {});
    const parsed = webSearchPublicConfigSchema.safeParse(raw);
    if (!parsed.success) return { ...DEFAULT_WEB_SEARCH_PUBLIC_CONFIG };
    return {
      ...parsed.data,
      providerOrder: normalizeProviderOrder(parsed.data.providerOrder),
      preferredDomains: sanitizeDomainList(parsed.data.preferredDomains),
      blockedDomains: sanitizeDomainList(parsed.data.blockedDomains),
    };
  } catch {
    return { ...DEFAULT_WEB_SEARCH_PUBLIC_CONFIG };
  }
}

function readStoredSecrets(): WebSearchApiSecrets {
  try {
    const db = getDb();
    const row = db
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, WEB_SEARCH_SECRET_KEY))
      .get();
    if (!row?.value) return { ...EMPTY_SECRETS };
    const decrypted = decryptSecret(row.value);
    const parsed = safeJsonParse<Partial<WebSearchApiSecrets>>(decrypted, {});
    return {
      tavilyApiKey: typeof parsed.tavilyApiKey === "string" ? parsed.tavilyApiKey.trim() : "",
      braveApiKey: typeof parsed.braveApiKey === "string" ? parsed.braveApiKey.trim() : "",
      serperApiKey: typeof parsed.serperApiKey === "string" ? parsed.serperApiKey.trim() : "",
      exaApiKey: typeof parsed.exaApiKey === "string" ? parsed.exaApiKey.trim() : "",
    };
  } catch {
    return { ...EMPTY_SECRETS };
  }
}

export function getWebSearchRuntimeConfig(): WebSearchRuntimeConfig {
  const pub = readStoredPublicConfig();
  const storedSecrets = readStoredSecrets();
  const envSearxng = (process.env.SEARXNG_URL || "").trim();

  return {
    ...pub,
    searxngUrl: pub.searxngUrl || envSearxng,
    secrets: {
      tavilyApiKey: storedSecrets.tavilyApiKey || (process.env.TAVILY_API_KEY || "").trim(),
      braveApiKey: storedSecrets.braveApiKey || (process.env.BRAVE_SEARCH_API_KEY || "").trim(),
      serperApiKey: storedSecrets.serperApiKey || (process.env.SERPER_API_KEY || "").trim(),
      exaApiKey: storedSecrets.exaApiKey || (process.env.EXA_API_KEY || "").trim(),
    },
  };
}

export function getWebSearchClientSettings(): WebSearchClientSettings {
  const pub = readStoredPublicConfig();
  const storedSecrets = readStoredSecrets();

  const buildKeyState = (stored: string, envName: string) => {
    const envVal = (process.env[envName] || "").trim();
    const effective = stored || envVal;
    return {
      hasKey: Boolean(effective),
      masked: effective ? maskApiKey(effective) : "",
      fromEnv: !stored && Boolean(envVal),
    };
  };

  const envSearxng = (process.env.SEARXNG_URL || "").trim();
  return {
    ...pub,
    searxngUrl: pub.searxngUrl || envSearxng,
    searxngFromEnv: !pub.searxngUrl && Boolean(envSearxng),
    keys: {
      tavily: buildKeyState(storedSecrets.tavilyApiKey, "TAVILY_API_KEY"),
      brave: buildKeyState(storedSecrets.braveApiKey, "BRAVE_SEARCH_API_KEY"),
      serper: buildKeyState(storedSecrets.serperApiKey, "SERPER_API_KEY"),
      exa: buildKeyState(storedSecrets.exaApiKey, "EXA_API_KEY"),
    },
  };
}

export function saveWebSearchSettings(rawInput: unknown): WebSearchClientSettings {
  const parsed: WebSearchUpdateInput = webSearchUpdateSchema.parse(rawInput);
  const currentPub = readStoredPublicConfig();
  const currentSecrets = readStoredSecrets();

  const nextPub: WebSearchPublicConfig = {
    engineMode: parsed.engineMode ?? currentPub.engineMode,
    defaultDepth: parsed.defaultDepth ?? currentPub.defaultDepth,
    providerOrder: parsed.providerOrder
      ? normalizeProviderOrder(parsed.providerOrder)
      : currentPub.providerOrder,
    searxngUrl:
      parsed.searxngUrl !== undefined
        ? parsed.searxngUrl.trim().replace(/\/+$/, "")
        : currentPub.searxngUrl,
    preferredDomains:
      parsed.preferredDomains !== undefined
        ? sanitizeDomainList(parsed.preferredDomains)
        : currentPub.preferredDomains,
    blockedDomains:
      parsed.blockedDomains !== undefined
        ? sanitizeDomainList(parsed.blockedDomains)
        : currentPub.blockedDomains,
    enableAcademicChannels:
      parsed.enableAcademicChannels ?? currentPub.enableAcademicChannels,
    enablePlaywrightFallback:
      parsed.enablePlaywrightFallback ?? currentPub.enablePlaywrightFallback,
  };

  if (nextPub.searxngUrl) {
    const u = new URL(nextPub.searxngUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      throw new Error("SearXNG URL must use http:// or https://");
    }
  }

  const nextSecrets: WebSearchApiSecrets = {
    tavilyApiKey: parsed.clearTavilyApiKey
      ? ""
      : parsed.tavilyApiKey?.trim()
        ? parsed.tavilyApiKey.trim()
        : currentSecrets.tavilyApiKey,
    braveApiKey: parsed.clearBraveApiKey
      ? ""
      : parsed.braveApiKey?.trim()
        ? parsed.braveApiKey.trim()
        : currentSecrets.braveApiKey,
    serperApiKey: parsed.clearSerperApiKey
      ? ""
      : parsed.serperApiKey?.trim()
        ? parsed.serperApiKey.trim()
        : currentSecrets.serperApiKey,
    exaApiKey: parsed.clearExaApiKey
      ? ""
      : parsed.exaApiKey?.trim()
        ? parsed.exaApiKey.trim()
        : currentSecrets.exaApiKey,
  };

  const db = getDb();
  const now = Date.now();
  const hasAnySecret = Object.values(nextSecrets).some(Boolean);

  db.transaction((tx) => {
    const configVal = JSON.stringify(nextPub);
    tx.insert(schema.appSettings)
      .values({ key: WEB_SEARCH_CONFIG_KEY, value: configVal, updatedAt: now })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { value: configVal, updatedAt: now },
      })
      .run();

    if (hasAnySecret) {
      const encrypted = encryptSecret(JSON.stringify(nextSecrets));
      tx.insert(schema.appSettings)
        .values({ key: WEB_SEARCH_SECRET_KEY, value: encrypted, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.appSettings.key,
          set: { value: encrypted, updatedAt: now },
        })
        .run();
    } else {
      tx.delete(schema.appSettings)
        .where(eq(schema.appSettings.key, WEB_SEARCH_SECRET_KEY))
        .run();
    }
  });

  return getWebSearchClientSettings();
}

export function hasConfiguredExternalSearchProvider(
  cfg: WebSearchRuntimeConfig
): boolean {
  return Boolean(
    cfg.secrets.tavilyApiKey ||
      cfg.secrets.braveApiKey ||
      cfg.secrets.serperApiKey ||
      cfg.secrets.exaApiKey ||
      cfg.searxngUrl
  );
}

/**
 * Decides whether to route web search through PageWise's enhanced engine
 * versus a provider's built-in native search (Google Search / OpenAI / Anthropic).
 */
export function shouldUsePageWiseWebSearch(
  cfg: WebSearchRuntimeConfig,
  supportsNativeWebSearch: boolean,
  allowProviderDefined: boolean
): boolean {
  if (!supportsNativeWebSearch || !allowProviderDefined) return true;
  if (cfg.engineMode === "pagewise") return true;
  if (cfg.engineMode === "native") return false;
  // "auto": prefer PageWise enhanced engine whenever user configured custom search APIs
  // or custom domain trust rules (allowlist/blocklist); otherwise allow native search.
  return (
    hasConfiguredExternalSearchProvider(cfg) ||
    cfg.preferredDomains.length > 0 ||
    cfg.blockedDomains.length > 0
  );
}
