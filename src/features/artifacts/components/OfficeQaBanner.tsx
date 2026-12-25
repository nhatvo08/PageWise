"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, GitCompare, RotateCcw, Sparkles, X } from "lucide-react";
import { auditOfficeArtifact } from "../office-qa";
import type { VersionedStudioArtifact } from "../schemas";

interface OfficeQaBannerProps {
  artifact: VersionedStudioArtifact;
  draftCode: string;
  previousVersion?: VersionedStudioArtifact;
  locale: "vi" | "en";
  onOpenDiff: () => void;
  onRevertPrevious?: () => void;
  onAskAiFixQa?: (prompt: string) => void;
}

export function OfficeQaBanner({
  artifact,
  draftCode,
  previousVersion,
  locale,
  onOpenDiff,
  onRevertPrevious,
  onAskAiFixQa,
}: OfficeQaBannerProps) {
  const vi = locale === "vi";
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const isOffice = artifact.kind === "docx" || artifact.kind === "xlsx" || artifact.kind === "pptx";

  const qa = useMemo(() => {
    if (!isOffice || artifact.isStreaming || !draftCode.trim()) return undefined;
    return auditOfficeArtifact(artifact.kind, draftCode);
  }, [isOffice, artifact.kind, artifact.isStreaming, draftCode]);

  if (!isOffice || artifact.isStreaming || dismissedId === artifact.id) return null;

  const hasIssues = Boolean(qa && (qa.errorCount > 0 || qa.warningCount > 0));
  const isNewAiVersion = artifact.version > 1 && artifact.source === "ai" && Boolean(previousVersion);

  if (!hasIssues && !isNewAiVersion) return null;

  const qaFixPrompt = qa
    ? (vi
        ? `Hãy kiểm tra và sửa triệt để các vấn đề QA sau bằng officeOps:\n${qa.issues.map(i => `- [${i.severity}] ${i.location}: ${i.message}`).join("\n")}`
        : `Please fix all of the following Office QA issues using officeOps:\n${qa.issues.map(i => `- [${i.severity}] ${i.location}: ${i.message}`).join("\n")}`)
    : "";

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1.5 text-[11px]">
      <div className="flex min-w-0 items-center gap-2">
        {hasIssues ? (
          <>
            <AlertTriangle className={`size-3.5 shrink-0 ${qa!.errorCount > 0 ? "text-red-500" : "text-amber-500"}`} />
            <span className="truncate font-medium text-[var(--text-primary)]">
              {vi
                ? `Office QA: ${qa!.errorCount} lỗi, ${qa!.warningCount} cảnh báo`
                : `Office QA: ${qa!.errorCount} error(s), ${qa!.warningCount} warning(s)`}
            </span>
            <span className="hidden truncate text-[var(--text-muted)] sm:inline">
              — {qa!.issues[0]?.location}: {qa!.issues[0]?.message}
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
            <span className="font-medium text-[var(--text-primary)]">
              {vi ? `AI đã cập nhật phiên bản v${artifact.version}` : `AI updated to v${artifact.version}`}
            </span>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {hasIssues && onAskAiFixQa && (
          <button
            type="button"
            onClick={() => onAskAiFixQa(qaFixPrompt)}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--accent)] px-2 py-0.5 font-medium text-white hover:opacity-90"
          >
            <Sparkles className="size-3" />
            {vi ? "AI Sửa Lỗi" : "AI Fix QA"}
          </button>
        )}
        {isNewAiVersion && (
          <>
            <button
              type="button"
              onClick={onOpenDiff}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <GitCompare className="size-3" />
              {vi ? "Xem Diff" : "View Diff"}
            </button>
            {onRevertPrevious && (
              <button
                type="button"
                onClick={onRevertPrevious}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <RotateCcw className="size-3" />
                {vi ? `Hoàn tác v${previousVersion!.version}` : `Undo to v${previousVersion!.version}`}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={() => setDismissedId(artifact.id)}
          aria-label="Dismiss"
          className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
        >
          <X className="size-3" />
        </button>
      </div>
    </div>
  );
}
