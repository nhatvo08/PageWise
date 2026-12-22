/**
 * Browser & Node-compatible async deflate-raw decompressor for draw.io `<mxlibrary>`
 * entries whose `xml` field is raw-deflate + base64 + URI-encoded.
 */
export async function inflateDrawioDeflateAsync(base64Deflated: string): Promise<string | null> {
  if (!base64Deflated) return null;
  try {
    const clean = base64Deflated.replace(/\s+/g, "");
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    if (typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      await writer.write(bytes);
      await writer.close();
      const out = await new Response(ds.readable).text();
      try {
        return decodeURIComponent(out);
      } catch {
        return out;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Pre-inflate all compressed `xml` entries inside a draw.io `<mxlibrary>` JSON array
 * so synchronous parsers/compilers can process them without Node `zlib`.
 */
export async function preInflateMxLibraryAsync(rawText: string): Promise<string> {
  const libMatch = /<mxlibrary\b([^>]*)>([\s\S]*?)<\/mxlibrary>/i.exec(rawText);
  if (!libMatch) return rawText;
  let arr: unknown;
  try {
    arr = JSON.parse(libMatch[2].trim());
  } catch {
    return rawText;
  }
  if (!Array.isArray(arr)) return rawText;

  let changed = false;
  const out = await Promise.all(
    arr.map(async (item) => {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as { xml?: unknown }).xml === "string"
      ) {
        const xml = (item as { xml: string }).xml.trim();
        if (xml && !xml.startsWith("<") && !xml.startsWith("&lt;")) {
          const inflated = await inflateDrawioDeflateAsync(xml);
          if (inflated) {
            changed = true;
            return { ...(item as Record<string, unknown>), xml: inflated };
          }
        }
      }
      return item;
    })
  );

  if (!changed) return rawText;
  return `<mxlibrary${libMatch[1]}>${JSON.stringify(out)}</mxlibrary>`;
}
