"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { useOptionalApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui/Button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const app = useOptionalApp();
  const isVi = (app?.locale ?? "vi") === "vi";

  useEffect(() => {
    console.error("[PageWise route error]", error);
  }, [error]);

  const title =
    app?.t("errorBoundaryTitle") ??
    (isVi ? "Đã xảy ra sự cố không mong muốn" : "Something went wrong");
  const desc =
    app?.t("errorBoundaryDesc") ??
    (isVi
      ? "Trang này gặp lỗi trong quá trình hiển thị. Dữ liệu đã lưu của bạn vẫn an toàn."
      : "This page ran into an unexpected error while rendering. Your saved data is safe.");
  const retryLabel =
    app?.t("errorBoundaryRetry") ?? (isVi ? "Thử lại" : "Try again");
  const homeLabel =
    app?.t("errorBoundaryHome") ?? (isVi ? "Về trang chủ" : "Back to home");

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-primary px-4 py-12 text-text-primary">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-elevated p-6 shadow-xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold text-text-primary">
              {title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">
              {desc}
            </p>
            {error?.digest && (
              <p className="mt-2 font-mono text-[11px] text-text-muted">
                Digest: {error.digest}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <Link
            href="/"
            className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-border-subtle bg-bg-secondary px-3.5 text-[13px] font-medium text-text-primary transition-colors hover:bg-bg-hover"
          >
            <Home className="h-3.5 w-3.5" />
            <span>{homeLabel}</span>
          </Link>
          <Button variant="primary" size="md" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{retryLabel}</span>
          </Button>
        </div>
      </div>
    </main>
  );
}
