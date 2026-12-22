"use client";

import { useOptionalApp } from "@/components/providers/AppProvider";

export interface RouteLoadingSkeletonProps {
  variant?: "workspace" | "split" | "grid";
  labelVi?: string;
  labelEn?: string;
}

export function RouteLoadingSkeleton({
  variant = "workspace",
  labelVi,
  labelEn,
}: RouteLoadingSkeletonProps) {
  const app = useOptionalApp();
  const locale = app?.locale ?? "vi";
  const label =
    locale === "vi"
      ? labelVi || app?.t("routeLoadingTitle") || "Đang tải không gian làm việc..."
      : labelEn || app?.t("routeLoadingTitle") || "Loading workspace...";

  return (
    <div
      className="flex min-h-screen flex-col"
      style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {/* Only the full-screen reader replaces the application navigation. */}
      {variant === "split" && <div
        className="flex h-14 items-center justify-between border-b px-4 sm:px-6"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="h-7 w-7 animate-pulse rounded-lg"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
          <div
            className="h-4 w-28 animate-pulse rounded"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
        </div>
        <div className="flex items-center gap-2">
          <div
            className="h-7 w-24 animate-pulse rounded-lg"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
          <div
            className="h-7 w-7 animate-pulse rounded-full"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
        </div>
      </div>}

      {/* Main body skeleton */}
      {variant === "split" ? (
        <div className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div
            className="flex flex-col gap-3 rounded-2xl border p-5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="h-6 w-2/3 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-4 w-full animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-4 w-11/12 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-4 w-4/5 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="mt-4 h-48 w-full animate-pulse rounded-xl"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            />
          </div>
          <div
            className="hidden flex-col gap-3 rounded-2xl border p-5 lg:flex"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="h-5 w-1/2 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-24 w-full animate-pulse rounded-xl"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            />
            <div
              className="h-24 w-full animate-pulse rounded-xl"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            />
          </div>
        </div>
      ) : variant === "grid" ? (
        <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
          <div
            className="h-7 w-48 animate-pulse rounded"
            style={{ backgroundColor: "var(--bg-hover)" }}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-4 p-4 md:grid-cols-[260px_minmax(0,1fr)]">
          <div
            className="hidden flex-col gap-2.5 rounded-2xl border p-4 md:flex"
            style={{
              backgroundColor: "var(--sidebar-bg)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className="h-8 animate-pulse rounded-lg"
                style={{ backgroundColor: "var(--bg-hover)" }}
              />
            ))}
          </div>
          <div
            className="flex flex-col gap-3 rounded-2xl border p-5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="h-6 w-1/2 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-4 w-full animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="h-4 w-5/6 animate-pulse rounded"
              style={{ backgroundColor: "var(--bg-hover)" }}
            />
            <div
              className="mt-3 h-40 w-full animate-pulse rounded-xl"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            />
          </div>
        </div>
      )}

      <span className="sr-only">{label}</span>
    </div>
  );
}
