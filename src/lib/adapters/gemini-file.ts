import { setTimeout as delay } from "node:timers/promises";
import { ApiError } from "@/shared/api/route-handler";

const origin = "https://generativelanguage.googleapis.com";
interface UploadedFile {
  name: string;
  uri: string;
  state: string;
}

/** Use the provider's temporary upload only when connecting directly to Google.
 * The resume URL and the returned URI must stay on the configured host. */
export async function withGeminiFile<T>(key: string, base: string, buffer: Buffer, mime: string, consume: (uri: URL) => Promise<T>) {
  if (base && new URL(base).origin !== origin) throw new ApiError(413, "Large-file upload requires the direct Gemini endpoint.");
  const headers = { "x-goog-api-key": key };
  const signal = AbortSignal.timeout(300000);
  const init = await fetch(origin + "/upload/v1beta/files", {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      ...headers,
      "Content-Type": "application/json",
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(buffer.length),
      "X-Goog-Upload-Header-Content-Type": mime,
    },
    body: JSON.stringify({ file: { display_name: "PageWise" } }),
  });
  const resume = init.headers.get("x-goog-upload-url");
  if (!init.ok || !resume || new URL(resume).origin !== origin) throw new ApiError(502, "Gemini file upload unavailable");
  const upload = await fetch(resume, {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      "Content-Type": mime,
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: new Uint8Array(buffer),
  });
  if (!upload.ok) throw new ApiError(502, "Gemini upload failed");
  let file: UploadedFile = (await upload.json()).file;
  if (!/^files\/[a-z0-9_-]+$/i.test(file.name)) throw new ApiError(502, "Invalid file reference");
  const url = origin + "/v1beta/" + file.name;
  try {
    while (file.state === "PROCESSING") {
      await delay(1800, undefined, { signal });
      const status = await fetch(url, { headers, signal, redirect: "error" });
      if (!status.ok) throw new ApiError(502, "Cannot check file status");
      file = await status.json();
    }
    if (file.state !== "ACTIVE" || new URL(file.uri).origin !== origin) throw new ApiError(502, "Media processing failed");
    return await consume(new URL(file.uri));
  } finally {
    await fetch(url, { method: "DELETE", headers, redirect: "error", signal: AbortSignal.timeout(10000) })
      .then((res) => {
        if (!res.ok) console.warn("Gemini temporary file cleanup failed");
      })
      .catch(() => console.warn("Gemini temporary file cleanup failed"));
  }
}
