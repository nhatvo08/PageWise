import JSZip from "jszip";

export interface ZipSafetyLimits {
  maxEntries?: number;
  maxTotalBytes?: number;
  maxEntryBytes?: number;
}

export const DEFAULT_ZIP_LIMITS: Required<ZipSafetyLimits> = {
  maxEntries: 6000,
  maxTotalBytes: 200 * 1024 * 1024,
  maxEntryBytes: 80 * 1024 * 1024,
};

/**
 * Bounds the decompressed size and entry count of an untrusted ZIP container
 * (DOCX/EPUB/PPTX) before handing it to a parser. Compressed upload size alone
 * does not protect against zip bombs.
 */
export async function assertSafeZipArchive(
  buffer: Buffer,
  limits: ZipSafetyLimits = {}
): Promise<void> {
  const maxEntries = limits.maxEntries ?? DEFAULT_ZIP_LIMITS.maxEntries;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_ZIP_LIMITS.maxTotalBytes;
  const maxEntryBytes = limits.maxEntryBytes ?? DEFAULT_ZIP_LIMITS.maxEntryBytes;

  const zip = await JSZip.loadAsync(buffer);
  const allEntries = Object.values(zip.files);
  if (allEntries.length > maxEntries) {
    throw new Error("Archive contains too many files");
  }
  const entries = allEntries.filter((entry) => !entry.dir);

  let total = 0;
  for (const entry of entries) {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let entryBytes = 0;
      const stream = entry.nodeStream("nodebuffer");
      stream.on("data", (chunk: Buffer) => {
        if (settled) return;
        entryBytes += chunk.length;
        total += chunk.length;
        if (entryBytes > maxEntryBytes || total > maxTotalBytes) {
          settled = true;
          if ("destroy" in stream && typeof stream.destroy === "function") {
            try {
              stream.destroy();
            } catch {
              // ignore
            }
          }
          reject(new Error("Archive exceeds safe uncompressed size limits"));
        }
      });
      stream.on("end", () => {
        if (settled) return;
        settled = true;
        resolve();
      });
      stream.on("error", (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      });
    });
  }
}
