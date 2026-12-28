export interface ChatUsageDayPoint {
  date: string; // YYYY-MM-DD
  requests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface ChatUsageModelBreakdown {
  model: string;
  providerName: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface ChatUsageSurfaceBreakdown {
  task: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface ChatUsageSummaryDTO {
  days: number;
  monthlyBudgetUsd: number | null;
  budgetUtilizationPct: number | null;
  totals: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
  sessionTotals: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  } | null;
  byDay: ChatUsageDayPoint[];
  byModel: ChatUsageModelBreakdown[];
  bySurface: ChatUsageSurfaceBreakdown[];
}
