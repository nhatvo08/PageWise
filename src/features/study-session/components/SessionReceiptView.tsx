"use client";

import Link from "next/link";
import { Brain, CheckCircle2, Gauge, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import { formatDuration } from "@/lib/utils";
import type { StudySessionReceipt } from "../schemas";

interface SessionReceiptViewProps {
  receipt: StudySessionReceipt;
  onNewSession: () => void;
}

export function SessionReceiptView({
  receipt,
  onNewSession,
}: SessionReceiptViewProps) {
  const { locale } = useApp();

  return (
    <div
      data-testid="session-receipt"
      className="mx-auto max-w-2xl rounded-2xl border border-border-subtle bg-bg-elevated p-6 space-y-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-text-primary">
            {locale === "vi"
              ? "Biên bản Năng lực sau phiên"
              : "Post-Session Competency Receipt"}
          </h2>
          <p className="text-xs text-text-secondary">
            {locale === "vi"
              ? `Hoàn thành ${receipt.completedCount}/${receipt.totalPlanned} bước trong ${formatDuration(receipt.activeSeconds, locale)}.`
              : `Completed ${receipt.completedCount}/${receipt.totalPlanned} steps in ${formatDuration(receipt.activeSeconds, locale)}.`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border-subtle bg-bg-primary p-3 space-y-1">
          <div className="flex items-center gap-1 text-[11px] text-text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            <span>{locale === "vi" ? "Chứng thực mới" : "Verified"}</span>
          </div>
          <div className="text-xl font-bold tabular-nums text-text-primary">
            +{receipt.verifiedPromotedCount}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-primary p-3 space-y-1">
          <div className="flex items-center gap-1 text-[11px] text-text-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>{locale === "vi" ? "Đã vá ngộ nhận" : "Resolved gaps"}</span>
          </div>
          <div className="text-xl font-bold tabular-nums text-text-primary">
            {receipt.misconceptionsResolvedCount}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-primary p-3 space-y-1">
          <div className="flex items-center gap-1 text-[11px] text-text-muted">
            <Wrench className="h-3.5 w-3.5 text-amber-600" />
            <span>{locale === "vi" ? "Thẻ Leech sửa" : "Leeches fixed"}</span>
          </div>
          <div className="text-xl font-bold tabular-nums text-text-primary">
            {receipt.leechesRepairedCount}
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-primary p-3 space-y-1">
          <div className="flex items-center gap-1 text-[11px] text-text-muted">
            <Gauge className="h-3.5 w-3.5 text-accent" />
            <span>{locale === "vi" ? "Hiệu chuẩn κ" : "Session κ"}</span>
          </div>
          <div className="text-xl font-bold tabular-nums text-text-primary">
            {receipt.sessionKappa !== null
              ? `${Math.round(receipt.sessionKappa * 100)}%`
              : "—"}
          </div>
        </div>
      </div>

      {receipt.deferredCount > 0 && (
        <div className="rounded-xl border border-border-subtle bg-bg-secondary/60 px-4 py-3 text-xs text-text-secondary">
          {locale === "vi"
            ? `Phiên hôm nay đã ưu tiên đúng các khái niệm quan trọng nhất (${receipt.deferredCount} mục tồn đọng đã được dàn đều sang các ngày tới, không tạo áp lực nợ ôn).`
            : `Today prioritized your highest-yield concepts (${receipt.deferredCount} remaining items were softly spaced across upcoming days with zero review-debt penalty).`}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <Link
            href="/mastery"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium text-text-primary hover:bg-bg-hover"
          >
            <Brain className="h-3.5 w-3.5 text-accent" />
            <span>
              {locale === "vi" ? "Xem Bản đồ Năng lực" : "View Mastery Map"}
            </span>
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium text-text-secondary hover:bg-bg-hover"
          >
            {locale === "vi" ? "Về trang Hôm nay" : "Back to Today"}
          </Link>
        </div>

        <Button variant="primary" size="sm" onClick={onNewSession}>
          {locale === "vi" ? "Bắt đầu phiên mới" : "Start another session"}
        </Button>
      </div>
    </div>
  );
}
