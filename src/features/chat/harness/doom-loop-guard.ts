/**
 * Doom-loop & runaway tool-call guard for the Unified Agent Harness.
 *
 * Detects:
 * 1. Identical repeated tool calls (same toolName + canonical args) within a sliding window.
 * 2. Consecutive tool errors across steps.
 *
 * Behavior:
 * - On the 2nd identical call (or 2nd identical failing call): returns a gentle
 *   `warn` recovery hint so the model can adjust arguments or synthesize an answer.
 * - On the 3rd identical call or >= maxConsecutiveErrors: blocks execution and trips
 *   `doomLoopTripped` so the loop terminates cleanly instead of burning steps.
 */

export interface DoomLoopGuardOptions {
  /** Identical calls before blocking (default: 3). */
  maxIdenticalCalls?: number;
  /** Consecutive tool failures before tripping the loop (default: 4). */
  maxConsecutiveErrors?: number;
  /** Sliding window size of recent tool calls to inspect (default: 12). */
  windowSize?: number;
}

export interface DoomLoopCheckResult {
  action: "allow" | "block";
  tripped: boolean;
  reason?: string;
  recoveryHint?: string;
}

interface RecordedCall {
  toolName: string;
  fingerprint: string;
  ok: boolean;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function fingerprintToolCall(toolName: string, args: unknown): string {
  try {
    return `${toolName}:${stableStringify(args)}`;
  } catch {
    return `${toolName}:[unserializable]`;
  }
}

export class DoomLoopGuard {
  private readonly maxIdenticalCalls: number;
  private readonly maxConsecutiveErrors: number;
  private readonly windowSize: number;
  private readonly recentCalls: RecordedCall[] = [];
  private consecutiveErrors = 0;
  private tripped = false;

  constructor(opts: DoomLoopGuardOptions = {}) {
    this.maxIdenticalCalls = Math.max(2, opts.maxIdenticalCalls ?? 3);
    this.maxConsecutiveErrors = Math.max(2, opts.maxConsecutiveErrors ?? 4);
    this.windowSize = Math.max(4, opts.windowSize ?? 12);
  }

  get isTripped(): boolean {
    return this.tripped;
  }

  get errorStreak(): number {
    return this.consecutiveErrors;
  }

  checkBeforeCall(
    toolName: string,
    args: unknown,
    locale: "vi" | "en" = "en"
  ): DoomLoopCheckResult {
    const fp = fingerprintToolCall(toolName, args);
    const matchingInWindow = this.recentCalls.filter((c) => c.fingerprint === fp);
    const matchingErrors = matchingInWindow.filter((c) => !c.ok).length;

    if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
      this.tripped = true;
      return {
        action: "block",
        tripped: true,
        reason:
          locale === "vi"
            ? `Công cụ đã gặp lỗi ${this.consecutiveErrors} lần liên tiếp. Dừng gọi thêm công cụ để tổng hợp câu trả lời.`
            : `Tools failed ${this.consecutiveErrors} times consecutively. Stopping further tool calls to synthesize the answer.`,
        recoveryHint:
          "Stop calling tools and answer the user directly using the information you already gathered, noting any limitation clearly.",
      };
    }

    if (matchingErrors >= 2 || matchingInWindow.length >= this.maxIdenticalCalls - 1) {
      this.tripped = true;
      return {
        action: "block",
        tripped: true,
        reason:
          locale === "vi"
            ? `Phát hiện vòng lặp gọi lại cùng một công cụ "${toolName}" với tham số giống hệt nhau.`
            : `Detected repeated identical calls to "${toolName}" with the same arguments.`,
        recoveryHint:
          `You already called "${toolName}" with identical arguments. Do not repeat it; either use different parameters or write your final response now.`,
      };
    }

    return { action: "allow", tripped: false };
  }

  recordResult(toolName: string, args: unknown, ok: boolean): void {
    const fp = fingerprintToolCall(toolName, args);
    this.recentCalls.push({ toolName, fingerprint: fp, ok });
    if (this.recentCalls.length > this.windowSize) {
      this.recentCalls.shift();
    }
    if (ok) {
      this.consecutiveErrors = 0;
    } else {
      this.consecutiveErrors += 1;
      if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
        this.tripped = true;
      }
    }
  }
}
