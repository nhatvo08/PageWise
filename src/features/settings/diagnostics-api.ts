export interface DiagnosticsLogItem {
  id: string;
  task: string;
  providerId: string;
  providerName: string;
  model: string;
  status: "ok" | "error" | "fallback" | "aborted";
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  errorMessage: string;
  promptPreview: string;
  responsePreview: string;
  scope: string;
  scopeId: string;
  createdAt: number;
}

export interface DiagnosticsSummaryData {
  totals: {
    requests: number;
    ok: number;
    errors: number;
    fallbacks: number;
    avgLatencyMs: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
  byTask: Array<{
    task: string;
    requests: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
  byModel: Array<{
    model: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
  dbStats: Record<string, number>;
  experimentalFlags: Record<string, boolean>;
  debugPayloadLogging: boolean;
}

async function parseErr(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export async function fetchDiagnosticsSummaryApi(): Promise<DiagnosticsSummaryData> {
  const res = await fetch("/api/settings/diagnostics/summary");
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load diagnostics summary"));
  return res.json();
}

export async function fetchDiagnosticsLogsApi(params?: {
  task?: string;
  status?: string;
  search?: string;
  limit?: number;
}): Promise<DiagnosticsLogItem[]> {
  const sp = new URLSearchParams();
  if (params?.task && params.task !== "all") sp.set("task", params.task);
  if (params?.status && params.status !== "all") sp.set("status", params.status);
  if (params?.search?.trim()) sp.set("search", params.search.trim());
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  const res = await fetch(`/api/settings/diagnostics/logs${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load AI request logs"));
  const data = (await res.json()) as { logs?: DiagnosticsLogItem[] };
  return data.logs ?? [];
}

export async function manageDiagnosticsLogsApi(
  action: "clear" | "prune"
): Promise<{ deletedCount: number }> {
  const res = await fetch("/api/settings/diagnostics/logs", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to update AI logs"));
  return res.json();
}
