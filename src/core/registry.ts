/**
 * Lightweight, client-safe typed registry helper for PageWise plugin sockets.
 * Zero DI/IoC framework magic: plain Map with duplicate-ID protection.
 */

export interface RegistryEntry {
  readonly id: string;
}

export interface CreateRegistryOptions {
  /** Allow replacing an existing entry with the same ID (default: false). */
  allowOverride?: boolean;
}

export interface PluginRegistry<T extends RegistryEntry> {
  readonly name: string;
  register(entry: T): () => void;
  registerMany(entries: readonly T[]): () => void;
  unregister(id: string): boolean;
  get(id: string): T | undefined;
  require(id: string): T;
  has(id: string): boolean;
  list(): readonly T[];
  filter(predicate: (entry: T) => boolean): readonly T[];
  clear(): void;
  size(): number;
}

export function createRegistry<T extends RegistryEntry>(
  name: string,
  options: CreateRegistryOptions = {}
): PluginRegistry<T> {
  const entries = new Map<string, T>();
  const allowOverride = options.allowOverride ?? false;

  const register = (entry: T): (() => void) => {
    const id = entry.id?.trim();
    if (!id) {
      throw new Error(`[Registry:${name}] Entry id must be a non-empty string.`);
    }
    if (!allowOverride && entries.has(id)) {
      throw new Error(`[Registry:${name}] Duplicate plugin id: "${id}".`);
    }
    entries.set(id, entry);
    return () => {
      if (entries.get(id) === entry) {
        entries.delete(id);
      }
    };
  };

  return {
    name,
    register,
    registerMany(list) {
      const cleanups = list.map((item) => register(item));
      return () => {
        for (const fn of cleanups) fn();
      };
    },
    unregister(id) {
      return entries.delete(id);
    },
    get(id) {
      return entries.get(id);
    },
    require(id) {
      const found = entries.get(id);
      if (!found) {
        throw new Error(`[Registry:${name}] Plugin not registered: "${id}".`);
      }
      return found;
    },
    has(id) {
      return entries.has(id);
    },
    list() {
      return Array.from(entries.values());
    },
    filter(predicate) {
      const out: T[] = [];
      for (const entry of entries.values()) {
        if (predicate(entry)) out.push(entry);
      }
      return out;
    },
    clear() {
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}
