import dns from "dns";
import net from "net";

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && [0, 2, 88].includes(parts[2])) return true;
  if (a === 198 && b >= 18 && b <= 19) return true; // benchmark
  if (a === 198 && b === 51 && parts[2] === 100) return true; // documentation
  if (a === 203 && b === 0 && parts[2] === 113) return true; // documentation
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function expandIpv6ToGroups(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0].toLowerCase();
  const hasDoubleColon = withoutZone.includes("::");
  if (hasDoubleColon && withoutZone.indexOf("::") !== withoutZone.lastIndexOf("::")) {
    return null;
  }

  const expandHalf = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        // Dotted-quad IPv4 suffix allowed only in final position
        if (i !== tokens.length - 1) return null;
        const octets = tok.split(".").map((n) => Number(n));
        if (
          octets.length !== 4 ||
          octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
        ) {
          return null;
        }
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  if (!hasDoubleColon) {
    const groups = expandHalf(withoutZone);
    return groups && groups.length === 8 ? groups : null;
  }

  const [leftStr, rightStr] = withoutZone.split("::");
  const left = expandHalf(leftStr);
  const right = expandHalf(rightStr);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function groupsToIpv4(g6: number, g7: number): string {
  return `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
}

function hasZeroPrefix(groups: number[], count: number): boolean {
  for (let i = 0; i < count; i++) {
    if (groups[i] !== 0) return false;
  }
  return true;
}

const EMBEDDED_IPV4_PREFIXES: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0, 0xffff], // IPv4-mapped IPv6 (::ffff:0:0/96)
  [0, 0, 0, 0, 0xffff, 0], // IPv4-translated IPv6 (::ffff:0:0:0/96, RFC 2765)
  [0, 0, 0, 0, 0, 0], // IPv4-compatible legacy IPv6 (::a.b.c.d)
  [0x0064, 0xff9b, 0, 0, 0, 0], // NAT64 well-known prefix (64:ff9b::/96)
];

const IPV6_G0_MASKED_PREFIXES: readonly (readonly [number, number])[] = [
  [0xfe00, 0xfc00], // Unique Local Addresses (fc00::/7)
  [0xffc0, 0xfe80], // Link-local (fe80::/10)
  [0xffc0, 0xfec0], // Deprecated site-local (fec0::/10)
  [0xff00, 0xff00], // Multicast (ff00::/8)
];

function isEmbeddedIpv4Reserved(groups: number[]): boolean | null {
  for (const prefix of EMBEDDED_IPV4_PREFIXES) {
    if (prefix.every((val, idx) => groups[idx] === val)) {
      return isPrivateOrReservedIpv4(groupsToIpv4(groups[6], groups[7]));
    }
  }
  return null;
}

function isReservedIpv6Prefix(groups: number[]): boolean {
  const [g0, g1, g2, g3] = groups;
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true; // Discard-only (100::/64)
  for (const [mask, prefix] of IPV6_G0_MASKED_PREFIXES) {
    if ((g0 & mask) === prefix) return true;
  }
  if (g0 === 0x2001 && (g1 === 0x0db8 || g1 === 0)) return true; // Documentation (2001:db8::/32) & Teredo (2001::/32)
  if (g0 === 0x2002) return true; // 6to4 (2002::/16)
  return g0 === 0x0064 && g1 === 0xff9b && g2 === 0x0001; // Local-use NAT64 (64:ff9b:1::/48)
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const groups = expandIpv6ToGroups(ip);
  if (!groups) return true; // Fail closed on unparseable IPv6

  // Unspecified (::) and loopback (::1)
  if (hasZeroPrefix(groups, 7) && (groups[7] === 0 || groups[7] === 1)) {
    return true;
  }

  const embeddedResult = isEmbeddedIpv4Reserved(groups);
  if (embeddedResult !== null) return embeddedResult;

  return isReservedIpv6Prefix(groups);
}

export function isPrivateOrLocalIp(address: string): boolean {
  const clean = address.replace(/^\[|\]$/g, "").trim();
  const ver = net.isIP(clean);
  if (ver === 4) return isPrivateOrReservedIpv4(clean);
  if (ver === 6) return isPrivateOrReservedIpv6(clean);
  return false;
}

export function validateExternalUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS URLs are supported");
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Local or internal network URLs are not allowed");
  }

  if (net.isIP(host) && isPrivateOrLocalIp(host)) {
    throw new Error("Private or loopback IP addresses are not allowed");
  }

  return parsed;
}

export function isHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Validates a URL and resolves it to public IP addresses. Returns the selected
 * addresses so callers can pin the connection and avoid a DNS-rebinding TOCTOU.
 */
export async function resolveSafeExternalUrl(rawUrl: string): Promise<{
  url: URL;
  addresses: string[];
}> {
  const parsed = validateExternalUrlSyntax(rawUrl);
  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");

  if (net.isIP(host)) {
    if (isPrivateOrLocalIp(host)) {
      throw new Error("Private or loopback IP addresses are not allowed");
    }
    return { url: parsed, addresses: [host] };
  }

  const records = await dns.promises.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error("Could not resolve hostname");
  }
  for (const rec of records) {
    if (isPrivateOrLocalIp(rec.address)) {
      throw new Error(
        "URL resolves to a private or loopback IP address and is blocked"
      );
    }
  }
  return {
    url: parsed,
    addresses: Array.from(new Set(records.map((rec) => rec.address))),
  };
}