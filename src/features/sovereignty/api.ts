import type { PrivacyScope, SovereigntyEntityType } from "@/core";
import { apiFetch } from "@/shared/api/http-client";
import type {
  BundleExportResult,
  BundleImportResult,
  BundleVerifyResult,
  CascadePurgeResult,
  SovereigntyOverview,
} from "./schemas";

export function fetchSovereigntyOverview(): Promise<SovereigntyOverview> {
  return apiFetch<SovereigntyOverview>("/api/sovereignty/bundle");
}

export function runBundleExport(input: {
  targetDir: string;
  includeRawFiles?: boolean;
}): Promise<BundleExportResult> {
  return apiFetch<BundleExportResult>("/api/sovereignty/bundle", {
    method: "POST",
    body: JSON.stringify({
      action: "export",
      targetDir: input.targetDir,
      includeRawFiles: input.includeRawFiles ?? true,
    }),
  });
}

export function runBundleVerify(targetDir: string): Promise<BundleVerifyResult> {
  return apiFetch<BundleVerifyResult>("/api/sovereignty/bundle", {
    method: "POST",
    body: JSON.stringify({ action: "verify", targetDir }),
  });
}

export function runBundleImport(input: {
  targetDir: string;
  dryRun?: boolean;
  includeRawFiles?: boolean;
}): Promise<BundleImportResult> {
  return apiFetch<BundleImportResult>("/api/sovereignty/bundle", {
    method: "POST",
    body: JSON.stringify({
      action: "import",
      targetDir: input.targetDir,
      dryRun: input.dryRun ?? true,
      includeRawFiles: input.includeRawFiles ?? true,
    }),
  });
}

export function patchEntityPrivacyOrProvenance(input: {
  entityType: SovereigntyEntityType;
  entityId: string;
  privacyMode?: PrivacyScope;
  verifyProvenance?: boolean;
  verifiedNote?: string;
}): Promise<{
  entityType: SovereigntyEntityType;
  entityId: string;
  privacyMode?: PrivacyScope;
  provenanceOrigin?: string;
}> {
  return apiFetch("/api/sovereignty/privacy", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function runCascadePurge(input: {
  entityType: "document" | "note" | "course";
  entityId: string;
  confirmEntityId: string;
  vacuum?: boolean;
}): Promise<CascadePurgeResult> {
  return apiFetch<CascadePurgeResult>("/api/sovereignty/purge", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
