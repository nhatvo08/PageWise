import type { ExtractedPageContent, WebSearchResponse } from "./types";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class BoundedTtlCache<T> {
  private map = new Map<string, CacheEntry<T>>();
  constructor(
    private readonly maxEntries: number,
    private readonly defaultTtlMs: number
  ) {}

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

const SEARCH_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PAGE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const searchResultCache = new BoundedTtlCache<WebSearchResponse>(
  180,
  SEARCH_TTL_MS
);
export const extractedPageCache = new BoundedTtlCache<ExtractedPageContent>(
  250,
  PAGE_TTL_MS
);

export function clearWebSearchCacheForTests(): void {
  searchResultCache.clear();
  extractedPageCache.clear();
}
