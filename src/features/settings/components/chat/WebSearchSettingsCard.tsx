"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import type {
  WebSearchClientSettings,
  WebSearchDepth,
  WebSearchEngineMode,
} from "@/lib/ai/web-search/types";
import {
  WebSearchProvidersList,
  type ApiKeyProvider,
} from "./WebSearchProvidersList";
import {
  WebSearchDomainsAndTest,
  type WebSearchTestResponse,
} from "./WebSearchDomainsAndTest";

function parseDomainTextarea(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function WebSearchModeControls({
  isVi,
  settings,
  saving,
  onSavePatch,
}: {
  isVi: boolean;
  settings: WebSearchClientSettings;
  saving: boolean;
  onSavePatch: (payload: Record<string, unknown>) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Ưu tiên Engine tìm kiếm" : "Search Engine Precedence"}
          </span>
          <select
            value={settings.engineMode}
            disabled={saving}
            onChange={(e) => onSavePatch({ engineMode: e.target.value as WebSearchEngineMode })}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="auto">
              {isVi
                ? "Tự động (ưu tiên PageWise khi có API/Allowlist)"
                : "Auto (PageWise when API/domain rules set)"}
            </option>
            <option value="pagewise">
              {isVi ? "Luôn dùng PageWise Search nâng cao" : "Always use PageWise Enhanced Search"}
            </option>
            <option value="native">
              {isVi ? "Ưu tiên Native Search của hãng AI" : "Prefer Provider Native Search"}
            </option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Độ sâu đọc nguồn mặc định" : "Default Search & Read Depth"}
          </span>
          <select
            value={settings.defaultDepth}
            disabled={saving}
            onChange={(e) => onSavePatch({ defaultDepth: e.target.value as WebSearchDepth })}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="fast">
              {isVi ? "Nhanh (đọc sâu 2 trang uy tín nhất)" : "Fast (auto-read top 2 sources)"}
            </option>
            <option value="balanced">
              {isVi
                ? "Cân bằng (đọc sâu 4 trang — khuyên dùng)"
                : "Balanced (auto-read top 4 — recommended)"}
            </option>
            <option value="deep">
              {isVi
                ? "Nghiên cứu sâu (đọc sâu 6 trang + đối chiếu)"
                : "Deep Research (auto-read top 6 + cross-check)"}
            </option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label
          className="flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
        >
          <input
            type="checkbox"
            checked={settings.enableAcademicChannels}
            disabled={saving}
            onChange={(e) => onSavePatch({ enableAcademicChannels: e.target.checked })}
            className="mt-0.5 accent-[var(--accent)]"
          />
          <span className="text-[11px] leading-snug" style={{ color: "var(--text-secondary)" }}>
            <strong className="block" style={{ color: "var(--text-primary)" }}>
              {isVi ? "Kênh học thuật chuyên sâu" : "Academic & Scholarly Channels"}
            </strong>
            {isVi
              ? "Tự gọi arXiv, OpenAlex, Semantic Scholar, PubMed cho câu hỏi khoa học/nghiên cứu."
              : "Query arXiv, OpenAlex, Semantic Scholar, and PubMed for research topics."}
          </span>
        </label>

        <label
          className="flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
        >
          <input
            type="checkbox"
            checked={settings.enablePlaywrightFallback}
            disabled={saving}
            onChange={(e) => onSavePatch({ enablePlaywrightFallback: e.target.checked })}
            className="mt-0.5 accent-[var(--accent)]"
          />
          <span className="text-[11px] leading-snug" style={{ color: "var(--text-secondary)" }}>
            <strong className="block" style={{ color: "var(--text-primary)" }}>
              {isVi ? "Playwright fallback cho trang SPA/JS" : "Playwright SPA Fallback"}
            </strong>
            {isVi
              ? "Tự render headless an toàn khi trang uy tín trả về HTML rỗng do JavaScript."
              : "Safely render JS-heavy pages headlessly when static HTML extraction is empty."}
          </span>
        </label>
      </div>
    </>
  );
}

export function WebSearchSettingsCard({ locale }: { locale: "vi" | "en" }) {
  const isVi = locale === "vi";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<WebSearchClientSettings | null>(null);

  const [keyDrafts, setKeyDrafts] = useState<Record<ApiKeyProvider, string>>({
    tavily: "",
    brave: "",
    serper: "",
    exa: "",
  });
  const [searxngDraft, setSearxngDraft] = useState("");
  const [preferredDraft, setPreferredDraft] = useState("");
  const [blockedDraft, setBlockedDraft] = useState("");

  const [testProvider, setTestProvider] = useState<string>("auto");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<WebSearchTestResponse | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/settings/web-search");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { settings: WebSearchClientSettings };
      setSettings(data.settings);
      setSearxngDraft(data.settings.searxngUrl || "");
      setPreferredDraft(data.settings.preferredDomains.join("\n"));
      setBlockedDraft(data.settings.blockedDomains.join("\n"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load web search settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const savePatch = async (
    payload: Record<string, unknown>,
    resetDraftKey?: ApiKeyProvider
  ) => {
    setSaving(true);
    setError("");
    setSavedNotice("");
    try {
      const res = await fetch("/api/settings/web-search", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        settings?: WebSearchClientSettings;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSettings(data.settings);
      setSearxngDraft(data.settings.searxngUrl || "");
      setPreferredDraft(data.settings.preferredDomains.join("\n"));
      setBlockedDraft(data.settings.blockedDomains.join("\n"));
      if (resetDraftKey) {
        setKeyDrafts((prev) => ({ ...prev, [resetDraftKey]: "" }));
      }
      setSavedNotice(isVi ? "Đã lưu cấu hình tìm kiếm Web" : "Web search settings saved");
      setTimeout(() => setSavedNotice(""), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const moveProvider = (index: number, delta: -1 | 1) => {
    if (!settings) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= settings.providerOrder.length) return;
    const nextOrder = [...settings.providerOrder];
    const [item] = nextOrder.splice(index, 1);
    nextOrder.splice(nextIdx, 0, item);
    void savePatch({ providerOrder: nextOrder });
  };

  const runConnectionTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/settings/web-search/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: testProvider,
          query: isVi ? "Next.js tài liệu chính thức" : "Next.js official documentation",
          locale,
        }),
      });
      setTestResult((await res.json()) as WebSearchTestResponse);
    } catch (err) {
      setTestResult({
        ok: false,
        provider: testProvider,
        durationMs: 0,
        providersUsed: [],
        failedProviders: [err instanceof Error ? err.message : "Request failed"],
        resultCount: 0,
        sample: [],
        error: err instanceof Error ? err.message : "Request failed",
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading || !settings) {
    return (
      <div
        className="rounded-2xl border p-4 text-xs flex items-center gap-2"
        style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>
          {isVi
            ? "Đang tải cấu hình Tìm kiếm Web nâng cao..."
            : "Loading enhanced Web Search settings..."}
        </span>
      </div>
    );
  }

  return (
    <section
      className="rounded-2xl border p-4 space-y-4"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Sparkles className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
          <div>
            <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              {isVi
                ? "Tìm kiếm Web nâng cao (DeepSeek-style Search & Source Quality)"
                : "Enhanced Web Search (DeepSeek-style Search & Source Quality)"}
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {isVi
                ? "Tự động tìm đa nguồn, chấm điểm uy tín, đọc sâu nội dung (HTML/PDF/SPA) và hỗ trợ cắm thêm Search API mã hóa có fallback tự động."
                : "Multi-engine search with domain authority ranking, automatic deep reading (HTML/PDF/SPA), and optional encrypted Search API keys with automatic failover."}
            </p>
          </div>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {savedNotice}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <WebSearchModeControls
        isVi={isVi}
        settings={settings}
        saving={saving}
        onSavePatch={(payload) => void savePatch(payload)}
      />

      <WebSearchProvidersList
        locale={locale}
        settings={settings}
        saving={saving}
        keyDrafts={keyDrafts}
        searxngDraft={searxngDraft}
        onChangeKeyDraft={(provider, value) =>
          setKeyDrafts((prev) => ({ ...prev, [provider]: value }))
        }
        onChangeSearxngDraft={setSearxngDraft}
        onMoveProvider={moveProvider}
        onSavePatch={(payload, resetDraftKey) => void savePatch(payload, resetDraftKey)}
      />

      <WebSearchDomainsAndTest
        locale={locale}
        saving={saving}
        testing={testing}
        providerOrder={settings.providerOrder}
        preferredDraft={preferredDraft}
        blockedDraft={blockedDraft}
        testProvider={testProvider}
        testResult={testResult}
        onChangePreferred={setPreferredDraft}
        onChangeBlocked={setBlockedDraft}
        onSaveDomains={() =>
          void savePatch({
            preferredDomains: parseDomainTextarea(preferredDraft),
            blockedDomains: parseDomainTextarea(blockedDraft),
          })
        }
        onChangeTestProvider={setTestProvider}
        onRunTest={() => void runConnectionTest()}
      />
    </section>
  );
}
