import { z } from "zod";

function normalizeWebUrl(input: string): string {
  const raw = input.trim();
  if (!raw || /[\r\n\\]/.test(raw)) return "";
  if (/^[a-z][a-z\d+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)
    && !/^[^/:]+\.[^/:]+:\d+(?:[/?#]|$)/.test(raw)) return "";
  const candidate = /^https?:\/\//i.test(raw) ? raw : "https://" + raw.replace(/^\/\//, "");
  try {
    const url = new URL(candidate);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    if (!url.hostname.includes(".") && !url.hostname.includes(":")) return "";
    return url.href;
  } catch {
    return "";
  }
}

const videoOptions = {
  videoTitle: z.string().trim().max(240).optional(),
  captionLanguage: z.enum(["auto", "vi", "en"]).optional(),
  videoMode: z.enum(["auto", "free", "speech", "captions", "gemini"]).optional(),
};

export const importUrlSchema = z.object({
  ...videoOptions,
  renderMode: z.enum(["auto", "javascript", "static"]).default("auto"),
  url: z.string().max(8192).transform(normalizeWebUrl).pipe(z.string().min(1).max(8192)),
  folder: z.string().max(120).optional().default(""),
  tags: z.array(z.string().max(60)).max(20).optional().default([]),
  pastedText: z.string().trim().min(1).max(500_000).optional(),
});

export type ImportUrlInput = z.output<typeof importUrlSchema>;
export type UrlRenderMode = ImportUrlInput["renderMode"];

export type VideoOptions = Pick<ImportUrlInput, "videoTitle" | "videoMode" | "captionLanguage">;
export const importMediaSchema = z.object({
  ...videoOptions,
  youtubeUrl: importUrlSchema.shape.url.optional(),
  title: videoOptions.videoTitle,
  transcriptText: z.string().trim().max(1_000_000).optional(),
  windowSeconds: z.number().int().min(30).max(180).default(75),
  folder: importUrlSchema.shape.folder,
  tags: importUrlSchema.shape.tags,
}).refine(input => input.youtubeUrl || input.transcriptText);
