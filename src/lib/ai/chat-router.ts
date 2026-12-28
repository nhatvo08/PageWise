export type ChatRoutingTier = "fast" | "balanced" | "deep";

export interface ChatRoutingConfig {
  enabled: boolean;
  fastProviderId: string;
  balancedProviderId: string;
  deepProviderId: string;
  monthlyBudgetUsd: number | null;
}

export const DEFAULT_CHAT_ROUTING_CONFIG: ChatRoutingConfig = {
  enabled: false,
  fastProviderId: "",
  balancedProviderId: "",
  deepProviderId: "",
  monthlyBudgetUsd: null,
};

export interface ChatRoutingSignals {
  message: string;
  hasImage?: boolean;
  attachmentCount?: number;
  workspaceFileCount?: number;
  refCount?: number;
  webSearch?: boolean;
  codeExecution?: boolean;
  deepResearch?: boolean;
  historyChars?: number;
}

export interface ChatRoutingDecision {
  tier: ChatRoutingTier;
  reasonVi: string;
  reasonEn: string;
}

const DEEP_COMMAND_RE = /^\/(?:research|plan|analyze|compare|grill-me|artifact)\b/i;
const DEEP_KEYWORD_RE =
  /(?:chứng minh|phân tích sâu|so sánh chi tiết|kiến trúc|thiết kế hệ thống|tối ưu thuật toán|gỡ lỗi|refactor|prove\b|derive\b|architecture|trade-?off|deep dive|root cause|compare.*and.*in detail|step-by-step analysis)/i;
const FAST_SIMPLE_RE =
  /^(?:dịch|translate|định nghĩa|define|tóm tắt ngắn|what is|là gì|giải thích ngắn|ví dụ ngắn|ok|cảm ơn|thanks)/i;

export function parseChatRoutingConfig(raw: unknown): ChatRoutingConfig {
  if (!raw) return { ...DEFAULT_CHAT_ROUTING_CONFIG };
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_CHAT_ROUTING_CONFIG };
    }
  }
  if (!obj || typeof obj !== "object") {
    return { ...DEFAULT_CHAT_ROUTING_CONFIG };
  }
  const rec = obj as Record<string, unknown>;
  const rawBudget = rec.monthlyBudgetUsd;
  const budget =
    typeof rawBudget === "number" && Number.isFinite(rawBudget) && rawBudget > 0
      ? Math.min(10_000, Math.round(rawBudget * 100) / 100)
      : null;

  return {
    enabled: Boolean(rec.enabled),
    fastProviderId:
      typeof rec.fastProviderId === "string" ? rec.fastProviderId.slice(0, 120) : "",
    balancedProviderId:
      typeof rec.balancedProviderId === "string"
        ? rec.balancedProviderId.slice(0, 120)
        : "",
    deepProviderId:
      typeof rec.deepProviderId === "string" ? rec.deepProviderId.slice(0, 120) : "",
    monthlyBudgetUsd: budget,
  };
}

/**
 * Deterministic, zero-latency (0ms, 0 extra tokens) chat model tier classifier.
 */
export function resolveDeterministicChatTier(
  signals: ChatRoutingSignals
): ChatRoutingDecision {
  const text = (signals.message ?? "").trim();
  const totalContextItems =
    (signals.attachmentCount ?? 0) +
    (signals.workspaceFileCount ?? 0) +
    (signals.refCount ?? 0);
  const historyChars = signals.historyChars ?? 0;

  if (signals.deepResearch || DEEP_COMMAND_RE.test(text)) {
    return {
      tier: "deep",
      reasonVi: "Tác vụ nghiên cứu / lập kế hoạch chuyên sâu",
      reasonEn: "Deep research or planning workflow",
    };
  }
  if (signals.codeExecution || totalContextItems >= 2 || historyChars > 24_000) {
    return {
      tier: "deep",
      reasonVi: "Ngữ cảnh lớn, nhiều tệp hoặc chạy mã phân tích",
      reasonEn: "Multi-file context, long history, or code execution",
    };
  }
  if (text.length > 900 || DEEP_KEYWORD_RE.test(text)) {
    return {
      tier: "deep",
      reasonVi: "Yêu cầu suy luận / phân tích phức tạp",
      reasonEn: "Complex reasoning or architectural analysis",
    };
  }

  const isShortSimple =
    text.length > 0 &&
    text.length <= 180 &&
    !signals.hasImage &&
    totalContextItems === 0 &&
    !signals.webSearch &&
    historyChars <= 8_000 &&
    (!text.includes("```") || FAST_SIMPLE_RE.test(text));

  if (isShortSimple) {
    return {
      tier: "fast",
      reasonVi: "Câu hỏi ngắn gọn, không cần suy luận nặng",
      reasonEn: "Short, straightforward prompt",
    };
  }

  return {
    tier: "balanced",
    reasonVi: "Tác vụ tiêu chuẩn cân bằng tốc độ & chất lượng",
    reasonEn: "Standard task balancing speed and quality",
  };
}

/**
 * Maps a resolved tier to a configured provider ID, falling back gracefully to
 * balanced or empty string (which preserves the default chat provider).
 */
export function pickRoutedProviderId(
  tier: ChatRoutingTier,
  config: ChatRoutingConfig
): string {
  if (tier === "deep") {
    return config.deepProviderId || config.balancedProviderId || "";
  }
  if (tier === "fast") {
    return config.fastProviderId || config.balancedProviderId || "";
  }
  return config.balancedProviderId || "";
}
