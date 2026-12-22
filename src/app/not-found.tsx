"use client";

import Link from "next/link";
import { Compass, Home } from "lucide-react";
import { useOptionalApp } from "@/components/providers/AppProvider";

export default function NotFound() {
  const app = useOptionalApp();
  const isVi = (app?.locale ?? "vi") === "vi";

  const title =
    app?.t("notFoundTitle") ??
    (isVi ? "Không tìm thấy trang" : "Page not found");
  const desc =
    app?.t("notFoundDesc") ??
    (isVi
      ? "Đường dẫn bạn truy cập không tồn tại hoặc nội dung đã bị di chuyển."
      : "The page you are looking for does not exist or may have been moved.");
  const homeLabel =
    app?.t("errorBoundaryHome") ?? (isVi ? "Về trang chủ" : "Back to home");

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-primary px-4 py-12 text-text-primary">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-elevated p-6 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-widest text-text-muted">
          404
        </p>
        <h1 className="mt-1 text-lg font-semibold text-text-primary">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          {desc}
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Home className="h-4 w-4" />
            <span>{homeLabel}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
