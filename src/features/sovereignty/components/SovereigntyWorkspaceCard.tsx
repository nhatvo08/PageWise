"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, FolderOutput, FileCheck2, FolderInput } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  fetchSovereigntyOverview,
  runBundleExport,
  runBundleImport,
  runBundleVerify,
} from "../api";
import type {
  BundleImportResult,
  BundleVerifyResult,
  SovereigntyOverview,
} from "../schemas";
import { SovereigntyPrivacyPanel } from "./SovereigntyPrivacyPanel";

export function SovereigntyWorkspaceCard() {
  const { t, locale } = useApp();
  const [overview, setOverview] = useState<SovereigntyOverview | null>(null);
  const [targetDir, setTargetDir] = useState("");
  const [includeRawFiles, setIncludeRawFiles] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(
    null
  );
  const [verifyResult, setVerifyResult] = useState<BundleVerifyResult | null>(null);
  const [importPreview, setImportPreview] = useState<BundleImportResult | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchSovereigntyOverview();
      setOverview(data);
    } catch {
      // Keep non-fatal if overview fails to load
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const showMessage = useCallback((text: string, isError = false) => {
    setStatusMsg({ text, isError });
  }, []);

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fn();
    } catch (err) {
      showMessage(err instanceof Error ? err.message : t("sovActionFailed"), true);
    } finally {
      setBusy(false);
    }
  }

  function handleExport() {
    if (!targetDir.trim()) return;
    setVerifyResult(null);
    setImportPreview(null);
    void runAction(async () => {
      const res = await runBundleExport({ targetDir, includeRawFiles });
      showMessage(
        `${t("sovExportSuccess")} (${res.fileCount} files · ${(res.totalBytes / 1048576).toFixed(2)} MiB)`
      );
      await loadOverview();
    });
  }

  function handleVerify() {
    if (!targetDir.trim()) return;
    setImportPreview(null);
    void runAction(async () => {
      const res = await runBundleVerify(targetDir);
      setVerifyResult(res);
      showMessage(
        res.valid ? t("sovVerifyValidMsg") : t("sovVerifyInvalidMsg"),
        !res.valid
      );
      await loadOverview();
    });
  }

  function handleImport(dryRun: boolean) {
    if (!targetDir.trim()) return;
    setVerifyResult(null);
    void runAction(async () => {
      const res = await runBundleImport({ targetDir, dryRun, includeRawFiles });
      setImportPreview(dryRun ? res : null);
      if (!dryRun) {
        showMessage(
          `${t("sovImportSuccess")} (+${res.wouldImport.documents} docs, +${res.wouldImport.notes} notes, +${res.wouldImport.concepts} concepts)`
        );
        await loadOverview();
      }
    });
  }

  const pb = overview?.provenanceBreakdown;

  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 rounded-xl border border-border p-5 text-sm"
    >
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 font-semibold text-base">
          <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{t("sovHeading")}</span>
        </h2>
        <p className="text-xs text-text-muted">{t("sovSubtitle")}</p>
      </div>

      {pb && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-lg bg-bg-secondary p-2.5 text-xs">
            <div className="text-text-muted">{t("sovOriginSource")}</div>
            <div className="mt-0.5 text-base font-semibold">{pb.source}</div>
          </div>
          <div className="rounded-lg bg-bg-secondary p-2.5 text-xs">
            <div className="text-text-muted">{t("sovOriginHuman")}</div>
            <div className="mt-0.5 text-base font-semibold text-emerald-600 dark:text-emerald-400">
              {pb.human}
            </div>
          </div>
          <div className="rounded-lg bg-bg-secondary p-2.5 text-xs">
            <div className="text-text-muted">{t("sovOriginAiInferred")}</div>
            <div className="mt-0.5 text-base font-semibold text-amber-600 dark:text-amber-400">
              {pb.ai_inferred}
            </div>
          </div>
          <div className="rounded-lg bg-bg-secondary p-2.5 text-xs">
            <div className="text-text-muted">{t("sovOriginAiVerified")}</div>
            <div className="mt-0.5 text-base font-semibold text-sky-600 dark:text-sky-400">
              {pb.ai_verified_by_human}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2.5 border-t border-border pt-4">
        <div>
          <h3 className="font-semibold text-sm">{t("sovBundleTitle")}</h3>
          <p className="text-xs text-text-muted">{t("sovBundleDesc")}</p>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-text-secondary">
            {t("sovBundleDirLabel")}
          </span>
          <input
            type="text"
            value={targetDir}
            onChange={(e) => setTargetDir(e.target.value)}
            placeholder={t("sovBundleDirPlaceholder")}
            className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={includeRawFiles}
            onChange={(e) => setIncludeRawFiles(e.target.checked)}
          />
          <span>{t("sovIncludeRawFiles")}</span>
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={!targetDir.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground disabled:opacity-50"
          >
            <FolderOutput className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("sovExportBtn")}</span>
          </button>
          <button
            type="button"
            onClick={handleVerify}
            disabled={!targetDir.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-text-primary hover:border-accent disabled:opacity-50"
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("sovVerifyBtn")}</span>
          </button>
          <button
            type="button"
            onClick={() => handleImport(true)}
            disabled={!targetDir.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-text-primary hover:border-accent disabled:opacity-50"
          >
            <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("sovImportPreviewBtn")}</span>
          </button>
        </div>

        {verifyResult && (
          <div className="rounded-lg border border-border bg-bg-secondary p-3 text-xs space-y-1">
            <div className="font-medium">
              {verifyResult.valid ? t("sovVerifyValidMsg") : t("sovVerifyInvalidMsg")}
            </div>
            <div className="text-text-muted">
              {t("sovCheckedFiles")}: {verifyResult.checkedFiles} ·{" "}
              {t("sovMissingFiles")}: {verifyResult.missingFiles.length} ·{" "}
              {t("sovCorruptedFiles")}: {verifyResult.corruptedFiles.length}
            </div>
          </div>
        )}

        {importPreview && (
          <div className="rounded-lg border border-border bg-bg-secondary p-3 text-xs space-y-2">
            <div className="font-medium">{t("sovImportPreviewTitle")}</div>
            <div className="text-text-muted">
              +{importPreview.wouldImport.documents} {t("sovTabDocuments")} · +
              {importPreview.wouldImport.notes} {t("sovTabNotes")} · +
              {importPreview.wouldImport.concepts} concepts · +
              {importPreview.wouldImport.flashcards} flashcards · +
              {importPreview.wouldImport.courses} {t("sovTabCourses")}
            </div>
            <button
              type="button"
              onClick={() => handleImport(false)}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground"
            >
              {t("sovImportApplyBtn")}
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <p
          role={statusMsg.isError ? "alert" : "status"}
          className={`rounded-lg px-3 py-2 text-xs ${
            statusMsg.isError
              ? "bg-danger/10 text-danger"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {statusMsg.text}
        </p>
      )}

      {overview && (
        <SovereigntyPrivacyPanel
          overview={overview}
          busy={busy}
          onRefresh={loadOverview}
          onMessage={showMessage}
        />
      )}

      {overview && overview.recentExports.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-3 text-xs">
          <div className="font-medium text-text-secondary">
            {t("sovRecentHistoryTitle")}
          </div>
          <div className="space-y-1">
            {overview.recentExports.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 text-text-muted"
              >
                <span className="truncate font-mono text-[11px]">
                  [{entry.mode}] {entry.targetDir}
                </span>
                <span>
                  {entry.status} · {new Date(entry.createdAt).toLocaleString(locale)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  );
}
