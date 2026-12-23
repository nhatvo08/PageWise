import type { DocumentFormatDescriptor } from "@/core";
import type { SupportedFileType } from "./types";

const mime: Record<string, string> = {
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  zip: "application/zip",
  json: "application/json",
  xml: "application/xml",
  ipynb: "application/x-ipynb+json",
};
export function fileMime(name: string) {
  const ext = name.toLowerCase().split(".").pop() || "";
  return Object.hasOwn(mime, ext) ? mime[ext] : "application/octet-stream";
}
function format(
  id: SupportedFileType,
  list: string,
  label: string,
  vi: string,
  en: string,
  viewerId: string = id,
): DocumentFormatDescriptor {
  const extensions = list ? list.split(" ") : [];
  return {
    id,
    extensions,
    label,
    unitLabelVi: vi,
    unitLabelEn: en,
    viewerId,
    mimeTypes: [...new Set(extensions.map((e) => mime[e]).filter(Boolean))],
    supportsToc: true,
    supportsVision: id === "image",
  };
}
export const extraFormats = [
  format("xlsx", "xlsx xls", "Excel", "Sheet", "Sheet"),
  format("csv", "csv tsv", "CSV / TSV", "Sheet", "Sheet", "xlsx"),
  format("image", "png jpg jpeg webp gif svg bmp", "Image", "Ảnh", "Image"),
  format("audio", "mp3 wav m4a ogg flac aac", "Audio", "Đoạn", "Segment"),
  format("video", "mp4 webm mov mkv", "Video", "Đoạn", "Segment", "audio"),
  format("code", "ts tsx js jsx mjs cjs py java c cpp cs go rs sql json yaml yml xml toml css sh r ipynb", "Code", "Phần", "Cell"),
  format("file", "zip", "File", "Tệp", "File"),
];
