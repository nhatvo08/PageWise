/**
 * Matches a hostname against a domain rule ("example.com" matches both exact
 * and subdomains; "*.example.com" matches subdomains only).
 */
export function domainMatchesPattern(hostname: string, pattern: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const rule = pattern.trim().toLowerCase().replace(/\.$/, "");
  if (!host || !rule) return false;
  if (rule.startsWith("*.")) {
    const suffix = rule.slice(2);
    return suffix.length > 0 && host.endsWith("." + suffix) && host.length > suffix.length + 1;
  }
  return host === rule || host.endsWith("." + rule);
}
