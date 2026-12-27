import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createId(prefix?: string): string {
  const raw = globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  return prefix ? `${prefix}_${raw}` : raw;
}

export function formatRelativeDate(
  isoOrMs: string | number | Date,
  locale: "vi" | "en" = "vi"
): string {
  const date = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 1) return locale === "vi" ? "Vừa xong" : "Just now";
  if (diffMin < 60)
    return locale === "vi" ? `${diffMin} phút trước` : `${diffMin}m ago`;
  if (diffHour < 24)
    return locale === "vi" ? `${diffHour} giờ trước` : `${diffHour}h ago`;
  if (diffDay < 7)
    return locale === "vi" ? `${diffDay} ngày trước` : `${diffDay}d ago`;
  return date.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDuration(seconds: number, locale: "vi" | "en" = "vi"): string {
  if (seconds < 60) return locale === "vi" ? `${seconds} giây` : `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return locale === "vi" ? `${mins} phút` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return locale === "vi"
    ? `${hours}g ${remMins}p`
    : `${hours}h ${remMins}m`;
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function countItemsByUnit(
  items: ReadonlyArray<{ unitIndex: number | null }>
): Map<number, number> {
  const map = new Map<number, number>();
  for (const item of items) {
    if (item.unitIndex !== null) {
      map.set(item.unitIndex, (map.get(item.unitIndex) || 0) + 1);
    }
  }
  return map;
}
