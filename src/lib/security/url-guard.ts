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

function isPrivateOrReservedIpv6(ip: string): boolean {
  const groups = expandIpv6ToGroups(ip);
  if (!groups) return true; // Fail closed on unparseable IPv6

  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;

  // Unspecified (::) and loopback (::1)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) {
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:0:0/96) — handles both dotted-quad and WHATWG normalized hex forms
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // IPv4-translated IPv6 (::ffff:0:0:0/96, RFC 2765)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) {
    const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // Discard-only address block (100::/64, RFC 6666)
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true;

  // IPv4-compatible legacy IPv6 (::a.b.c.d)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // NAT64 well-known prefix (64:ff9b::/96)
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
    return isPrivateOrReservedIpv4(ipv4);
  }

  // Unique Local Addresses (fc00::/7)
  if ((g0 & 0xfe00) === 0xfc00) return true;
  // Link-local (fe80::/10)
  if ((g0 & 0xffc0) === 0xfe80) return true;
  // Deprecated site-local (fec0::/10)
  if ((g0 & 0xffc0) === 0xfec0) return true;
  // Multicast (ff00::/8)
  if ((g0 & 0xff00) === 0xff00) return true;
  // Documentation prefix (2001:db8::/32)
  if (g0 === 0x2001 && g1 === 0x0db8) return true;
  // Teredo (2001::/32) and 6to4 (2002::/16) can embed private IPv4.
  if (g0 === 0x2001 && g1 === 0) return true;
  if (g0 === 0x2002) return true;
  // Local-use NAT64 prefix (64:ff9b:1::/48)
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0x0001) return true;

  return false;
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

/**
 * Validates that a URL points to a public external HTTP(S) host, including
 * resolving DNS to prevent SSRF against localhost, LAN, or cloud metadata IPs.
 */
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  return (await resolveSafeExternalUrl(rawUrl)).url;
}
