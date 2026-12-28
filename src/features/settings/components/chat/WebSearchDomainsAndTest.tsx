"use client";

import React from "react";
import { FlaskConical, Globe, Loader2, ShieldAlert } from "lucide-react";
import type { ExternalSearchApiProvider } from "@/lib/ai/web-search/types";
import { WEB_SEARCH_PROVIDER_META } from "./WebSearchProvidersList";

export interface WebSearchTestResponse {
  ok: boolean;
  provider: string;
  durationMs: number;
  providersUsed: string[];
  failedProviders: string[];
  resultCount: number;
  sample: Array<{
    title: string;
    domain: string;
    url: string;
    category: string;
    qualityScore: number;
  }>;
  error?: string;
}

interface WebSearchDomainsAndTestProps {
  locale: "vi" | "en";
  saving: boolean;
  testing: boolean;
  providerOrder: ExternalSearchApiProvider[];
  preferredDraft: string;
  blockedDraft: string;
  testProvider: string;
  testResult: WebSearchTestResponse | null;
  onChangePreferred: (val: string) => void;
  onChangeBlocked: (val: string) => void;
  onSaveDomains: () => void;
  onChangeTestProvider: (val: string) => void;
  onRunTest: () => void;
}

export function WebSearchDomainsAndTest({
  locale,
  saving,
  testing,
  providerOrder,
  preferredDraft,
  blockedDraft,
  testProvider,
  testResult,
  onChangePreferred,
  onChangeBlocked,
  onSaveDomains,
  onChangeTestProvider,
  onRunTest,
}: WebSearchDomainsAndTestProps) {
  const isVi = locale === "vi";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            <Globe className="h-3 w-3" style={{ color: "var(--accent)" }} />
            <span>{isVi ? "Tên miền ưu tiên (Allowlist / Boost)" : "Preferred Domains (Boost)"}</span>
          </div>
          <textarea
            rows={3}
            value={preferredDraft}
            onChange={(e) => onChangePreferred(e.target.value)}
            placeholder={"developer.mozilla.org\narxiv.org\nvnexpress.net"}
            className="w-full rounded-xl border p-2 text-xs font-mono"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            <ShieldAlert className="h-3 w-3 text-amber-500" />
            <span>{isVi ? "Tên miền chặn (Blocklist)" : "Blocked Domains (Blocklist)"}</span>
          </div>
          <textarea
            rows={3}
            value={blockedDraft}
            onChange={(e) => onChangeBlocked(e.target.value)}
            placeholder={"pinterest.com\nspam-example.xyz"}
            className="w-full rounded-xl border p-2 text-xs font-mono"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onSaveDomains}
          className="rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          {isVi ? "Lưu danh sách tên miền" : "Save Domain Lists"}
        </button>

        <div className="flex items-center gap-2">
          <select
            value={testProvider}
            onChange={(e) => onChangeTestProvider(e.target.value)}
            className="rounded-xl border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="auto">{isVi ? "Thử: Tự động (Auto)" : "Test: Auto"}</option>
            <option value="free">{isVi ? "Thử: Miễn phí (Free Tier)" : "Test: Free Multi-Engine"}</option>
            {providerOrder.map((p) => (
              <option key={p} value={p}>
                {isVi ? `Thử: ${WEB_SEARCH_PROVIDER_META[p].label}` : `Test: ${WEB_SEARCH_PROVIDER_META[p].label}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={testing}
            onClick={onRunTest}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-primary)",
            }}
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FlaskConical className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            )}
            <span>{isVi ? "Kiểm tra kết nối" : "Test Search"}</span>
          </button>
        </div>
      </div>

      {testResult && (
        <div
          className="rounded-xl border p-2.5 text-[11px] space-y-1.5"
          style={{
            borderColor: testResult.ok ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.4)",
            backgroundColor: testResult.ok ? "rgba(16,185,129,0.06)" : "rgba(239,68,68,0.06)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
            <span>
              {testResult.ok
                ? isVi
                  ? `Kết nối thành công · ${testResult.resultCount} nguồn (${testResult.durationMs}ms)`
                  : `Search succeeded · ${testResult.resultCount} sources (${testResult.durationMs}ms)`
                : testResult.error || (isVi ? "Kiểm tra thất bại" : "Search test failed")}
            </span>
            {testResult.providersUsed.length > 0 && (
              <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                {testResult.providersUsed.join(", ")}
              </span>
            )}
          </div>
          {testResult.sample.length > 0 && (
            <ul className="space-y-0.5 pl-3 list-disc" style={{ color: "var(--text-secondary)" }}>
              {testResult.sample.map((s) => (
                <li key={s.url} className="truncate">
                  <span className="font-medium">{s.title}</span>{" "}
                  <span className="font-mono text-[10px] opacity-75">
                    ({s.domain} · {s.category})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
