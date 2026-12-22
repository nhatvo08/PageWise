import { studyVideoId } from "@/lib/adapters/youtube-url";
import type { LibraryDoc } from "./types";

export function libraryType(doc: Pick<LibraryDoc, "fileType" | "sourceUrl" | "tags">) {
  return studyVideoId(doc) ? "video" : doc.fileType;
}

export function normalizeLibraryText(value: string) {
  return value.toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/đ/g, "d").trim().replace(/\s+/g, " ");
}
