import { ApiError } from "@/shared/api/route-handler";

/**
 * Reads a request body while enforcing a hard byte cap. `req.formData()` buffers
 * the whole body before callers can inspect `file.size`, so large/chunked
 * multipart requests could exhaust memory first.
 */
export async function readRequestBodyWithLimit(
  req: Request,
  maxBytes: number,
  tooLargeMessage = "Request body exceeds maximum allowed size"
): Promise<Buffer> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new ApiError(413, tooLargeMessage);
  }
  if (!req.body) return Buffer.alloc(0);

  const reader = req.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new ApiError(413, tooLargeMessage);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // reader may already be released after cancel
    }
  }
  return Buffer.concat(chunks, total);
}

export async function parseFormDataWithLimit(
  req: Request,
  maxBytes: number,
  tooLargeMessage = "Uploaded form data exceeds maximum allowed size"
): Promise<FormData> {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new ApiError(415, "Expected multipart/form-data request");
  }
  const body = await readRequestBodyWithLimit(req, maxBytes, tooLargeMessage);
  try {
    return await new Request("http://localhost/api/upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: new Uint8Array(body),
    }).formData();
  } catch {
    throw new ApiError(400, "Invalid multipart form data");
  }
}
