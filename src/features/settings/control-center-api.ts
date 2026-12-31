import { apiFetch } from "@/shared/api/http-client";
import type {
  ControlCenterSnapshotDTO,
  SettingsAuditLogItemDTO,
  SystemMaintenanceSnapshotDTO,
} from "./governance-types";

export async function fetchControlCenterSnapshotApi(): Promise<ControlCenterSnapshotDTO> {
  return apiFetch<ControlCenterSnapshotDTO>("/api/settings/control-center");
}

export async function runControlCenterRepairApi(
  action: "repair_broken_refs" | "clean_orphan_overrides" | "reset_circuit_breakers"
): Promise<{ ok: true; fixedCount: number; message: string }> {
  return apiFetch<{ ok: true; fixedCount: number; message: string }>(
    "/api/settings/control-center",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }
  );
}

export async function fetchMaintenanceSnapshotApi(
  scanOrphans = false
): Promise<SystemMaintenanceSnapshotDTO> {
  const qs = scanOrphans ? "?scanOrphans=1" : "";
  return apiFetch<SystemMaintenanceSnapshotDTO>(`/api/settings/maintenance${qs}`);
}

export async function runMaintenanceActionApi(input: {
  action:
    | "wal_checkpoint"
    | "vacuum"
    | "rebuild_fts"
    | "purge_orphan_overrides"
    | "clean_orphans";
  dryRun?: boolean;
  paths?: string[];
}): Promise<{
  ok: true;
  action: string;
  dryRun: boolean;
  affectedCount: number;
  reclaimedBytes: number;
  details: string;
}> {
  return apiFetch("/api/settings/maintenance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function fetchSettingsAuditLogsApi(filters?: {
  action?: string;
  search?: string;
  limit?: number;
}): Promise<SettingsAuditLogItemDTO[]> {
  const params = new URLSearchParams();
  if (filters?.action && filters.action !== "all") params.set("action", filters.action);
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  if (filters?.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  const data = await apiFetch<{ logs: SettingsAuditLogItemDTO[] }>(
    `/api/settings/audit${qs ? `?${qs}` : ""}`
  );
  return data.logs ?? [];
}

export async function rollbackSettingsAuditApi(
  auditId: string
): Promise<{ ok: true; restoredCount: number; scope: string; scopeId: string }> {
  return apiFetch("/api/settings/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "rollback", auditId }),
  });
}

export async function pruneSettingsAuditApi(): Promise<{
  ok: true;
  deletedByAge: number;
  deletedByCap: number;
}> {
  return apiFetch("/api/settings/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "prune" }),
  });
}
