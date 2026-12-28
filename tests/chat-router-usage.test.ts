import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  parseChatRoutingConfig,
  pickRoutedProviderId,
  resolveDeterministicChatTier,
} from "@/lib/ai/chat-router";
import { getChatUsageSummary, resolveChatAutoRouting } from "@/features/chat/server";
import { recordAiRequestLog } from "@/features/settings/server";

let tmpDir = "";

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-router-usage-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PAGEWISE_DATA_DIR;
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("Deterministic Smart Model Router & Usage Dashboard", () => {
  it("classifies fast, balanced, and deep tiers deterministically in 0ms", () => {
    expect(
      resolveDeterministicChatTier({ message: "FSRS là gì?" }).tier
    ).toBe("fast");

    expect(
      resolveDeterministicChatTier({
        message: "Hãy giải thích chi tiết cơ chế hoạt động của thuật toán FSRS so với SM-2, và cho ví dụ tính toán cụ thể theo từng lần ôn tập của sinh viên.",
        webSearch: true,
      }).tier
    ).toBe("balanced");

    expect(
      resolveDeterministicChatTier({
        message: "/research compare spaced repetition algorithms",
      }).tier
    ).toBe("deep");

    expect(
      resolveDeterministicChatTier({
        message: "Analyze these files",
        workspaceFileCount: 2,
      }).tier
    ).toBe("deep");
  });

  it("picks configured provider IDs with safe fallbacks", () => {
    const cfg = parseChatRoutingConfig({
      enabled: true,
      fastProviderId: "prov_fast",
      balancedProviderId: "prov_bal",
      deepProviderId: "",
      monthlyBudgetUsd: 25,
    });
    expect(pickRoutedProviderId("fast", cfg)).toBe("prov_fast");
    expect(pickRoutedProviderId("balanced", cfg)).toBe("prov_bal");
    expect(pickRoutedProviderId("deep", cfg)).toBe("prov_bal");
  });

  it("resolves auto-routing from app_settings and aggregates usage logs", () => {
    const db = getDb();
    db.insert(schema.appSettings)
      .values({
        key: "chatRoutingConfig",
        value: JSON.stringify({
          enabled: true,
          fastProviderId: "p_fast",
          balancedProviderId: "p_bal",
          deepProviderId: "p_deep",
          monthlyBudgetUsd: 10,
        }),
        updatedAt: Date.now(),
      })
      .run();

    const route = resolveChatAutoRouting({
      requestedProviderId: "auto",
      locale: "en",
      signals: { message: "Prove this theorem step by step", deepResearch: true },
    });
    expect(route.explicitProviderId).toBe("p_deep");
    expect(route.routedTier).toBe("deep");

    recordAiRequestLog({
      task: "standaloneChat",
      providerId: "p_deep",
      providerName: "OpenAI",
      model: "gpt-4o",
      status: "ok",
      latencyMs: 900,
      inputTokens: 1000,
      outputTokens: 500,
      scope: "session",
      scopeId: "sess_usage_1",
    });
    recordAiRequestLog({
      task: "readerChat",
      providerId: "p_fast",
      providerName: "Gemini",
      model: "gemini-2.5-flash",
      status: "ok",
      latencyMs: 400,
      inputTokens: 600,
      outputTokens: 200,
      scope: "session",
      scopeId: "sess_usage_2",
    });

    const summary = getChatUsageSummary({ days: 30, sessionId: "sess_usage_1" });
    expect(summary.totals.requests).toBe(2);
    expect(summary.totals.inputTokens).toBe(1600);
    expect(summary.totals.outputTokens).toBe(700);
    expect(summary.sessionTotals?.requests).toBe(1);
    expect(summary.byModel.length).toBe(2);
    expect(summary.bySurface.length).toBe(2);
    expect(summary.monthlyBudgetUsd).toBe(10);
  });
});
