export const PROVIDER_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;

export function isValidProviderKey(value: string): boolean {
  return PROVIDER_KEY_PATTERN.test(value.trim());
}

/**
 * Turns a display name into a stable, URL/header-safe provider identifier.
 */
export function slugifyProviderKey(value: string): string {
  const ascii = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  let key = ascii.slice(0, 56) || "provider";
  if (!/^[a-z]/.test(key)) key = `p-${key}`;
  return key.slice(0, 56).replace(/-+$/g, "");
}

export function makeUniqueProviderKey(
  base: string,
  existingKeys: Iterable<string>
): string {
  const taken = new Set<string>();
  for (const key of existingKeys) {
    const clean = key.trim().toLowerCase();
    if (clean) taken.add(clean);
  }
  const seed = isValidProviderKey(base) ? base.trim() : slugifyProviderKey(base);
  if (!taken.has(seed)) return seed;
  for (let suffix = 2; suffix < 10_000; suffix++) {
    const suffixText = `-${suffix}`;
    const candidate = `${seed.slice(0, 64 - suffixText.length)}${suffixText}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${seed.slice(0, 50)}-${Date.now().toString(36)}`;
}
