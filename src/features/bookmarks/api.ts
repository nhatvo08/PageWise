import { apiFetch } from "@/shared/api/http-client";
import type { BookmarkItem } from "@/contracts";
import type { CreateBookmarkInput, UpdateBookmarkInput } from "./schemas";

export async function fetchBookmarksApi(
  documentId: string
): Promise<BookmarkItem[]> {
  const data = await apiFetch<{ bookmarks: BookmarkItem[] }>(
    `/api/bookmarks?documentId=${encodeURIComponent(documentId)}`
  );
  return data.bookmarks || [];
}

export async function createBookmarkApi(
  input: CreateBookmarkInput
): Promise<BookmarkItem> {
  const data = await apiFetch<{ bookmark: BookmarkItem }>("/api/bookmarks", {
    method: "POST",
    body: input,
  });
  return data.bookmark;
}

export async function updateBookmarkApi(
  id: string,
  input: UpdateBookmarkInput
): Promise<BookmarkItem> {
  const data = await apiFetch<{ bookmark: BookmarkItem }>(
    `/api/bookmarks/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: input,
    }
  );
  return data.bookmark;
}

export async function deleteBookmarkApi(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/bookmarks/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
