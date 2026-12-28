"use client";

import React from "react";
import { ArrowDown, ArrowUp, KeyRound, Trash2 } from "lucide-react";
import type {
  ExternalSearchApiProvider,
  WebSearchClientSettings,
} from "@/lib/ai/web-search/types";

export const WEB_SEARCH_PROVIDER_META: Record<
  ExternalSearchApiProvider,
  { label: string; hintVi: string; hintEn: string }
> = {
  tavily: {
    label: "Tavily AI Search",
    hintVi: "Tối ưu cho LLM, trả sẵn nội dung bài viết sạch",
    hintEn: "LLM-native search with clean extracted content",
  },
  brave: {
    label: "Brave Search API",
    hintVi: "Chỉ mục độc lập chất lượng cao, hỗ trợ extra snippets",
    hintEn: "Independent high-quality index with extra snippets",
  },
  serper: {
    label: "Serper (Google Search)",
    hintVi: "Kết quả Google trực tiếp, độ phủ tiếng Việt rất tốt",
    hintEn: "Direct Google SERP results with strong multilingual coverage",
  },
  exa: {
    label: "Exa Semantic Search",
    hintVi: "Tìm ngữ nghĩa chuyên sâu cho tài liệu kỹ thuật & học thuật",
    hintEn: "Neural semantic search for technical and research sources",
  },
  searxng: {
    label: "SearXNG (Self-hosted)",
    hintVi: "Meta-search riêng tư, tự host (nhập URL gốc, VD https://search.example.com)",
    hintEn: "Private self-hosted meta-search (enter base URL, e.g. https://search.example.com)",
  },
};

export type ApiKeyProvider = "tavily" | "brave" | "serper" | "exa";

interface WebSearchProvidersListProps {
  locale: "vi" | "en";
  settings: WebSearchClientSettings;
  saving: boolean;
  keyDrafts: Record<ApiKeyProvider, string>;
  searxngDraft: string;
  onChangeKeyDraft: (provider: ApiKeyProvider, value: string) => void;
  onChangeSearxngDraft: (value: string) => void;
  onMoveProvider: (index: number, delta: -1 | 1) => void;
  onSavePatch: (
    payload: Record<string, unknown>,
    resetDraftKey?: ApiKeyProvider
  ) => void;
}

export function WebSearchProvidersList({
  locale,
  settings,
  saving,
  keyDrafts,
  searxngDraft,
  onChangeKeyDraft,
  onChangeSearxngDraft,
  onMoveProvider,
  onSavePatch,
}: WebSearchProvidersListProps) {
  const isVi = locale === "vi";

  return (
    <div className="space-y-2">
      <div
        className="flex items-center gap-1.5 text-[11px] font-semibold"
        style={{ color: "var(--text-secondary)" }}
      >
        <KeyRound className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span>
          {isVi
            ? "Search API chuyên nghiệp & Thứ tự ưu tiên (tùy chọn, lưu mã hóa)"
            : "Optional Search APIs & Priority Order (encrypted at rest)"}
        </span>
      </div>

      <div className="space-y-2">
        {settings.providerOrder.map((provider, idx) => {
          const meta = WEB_SEARCH_PROVIDER_META[provider];
          const isSearx = provider === "searxng";
          const keyInfo = !isSearx ? settings.keys[provider] : null;
          const hasConfigured = isSearx
            ? Boolean(settings.searxngUrl)
            : Boolean(keyInfo?.hasKey);

          return (
            <div
              key={provider}
              className="rounded-xl border p-2.5 space-y-2"
              style={{
                borderColor: hasConfigured ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: "var(--bg-secondary)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className="flex items-center gap-1.5 text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="font-mono text-[10px] opacity-60">#{idx + 1}</span>
                    <span>{meta.label}</span>
                    {hasConfigured && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {isSearx
                          ? settings.searxngFromEnv
                            ? "Env"
                            : isVi
                              ? "Đã cấu hình"
                              : "Configured"
                          : keyInfo?.fromEnv
                            ? `Env (${keyInfo.masked})`
                            : keyInfo?.masked}
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {isVi ? meta.hintVi : meta.hintEn}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={saving || idx === 0}
                    onClick={() => onMoveProvider(idx, -1)}
                    className="rounded-lg border p-1 disabled:opacity-30 cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                    title={isVi ? "Tăng ưu tiên" : "Move up"}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={saving || idx === settings.providerOrder.length - 1}
                    onClick={() => onMoveProvider(idx, 1)}
                    className="rounded-lg border p-1 disabled:opacity-30 cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                    title={isVi ? "Giảm ưu tiên" : "Move down"}
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {isSearx ? (
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={searxngDraft}
                    onChange={(e) => onChangeSearxngDraft(e.target.value)}
                    placeholder="https://searx.example.com"
                    className="flex-1 rounded-lg border px-2.5 py-1 text-xs"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onSavePatch({ searxngUrl: searxngDraft })}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                  >
                    {isVi ? "Lưu" : "Save"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    autoComplete="off"
                    value={keyDrafts[provider]}
                    onChange={(e) => onChangeKeyDraft(provider, e.target.value)}
                    placeholder={
                      keyInfo?.hasKey
                        ? isVi
                          ? "Nhập API key mới để thay thế..."
                          : "Enter new API key to replace..."
                        : isVi
                          ? "Dán API key..."
                          : "Paste API key..."
                    }
                    className="flex-1 rounded-lg border px-2.5 py-1 text-xs"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="button"
                    disabled={saving || !keyDrafts[provider].trim()}
                    onClick={() =>
                      onSavePatch(
                        { [`${provider}ApiKey`]: keyDrafts[provider].trim() },
                        provider
                      )
                    }
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                    style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                  >
                    {isVi ? "Lưu" : "Save"}
                  </button>
                  {keyInfo?.hasKey && !keyInfo.fromEnv && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        onSavePatch({
                          [`clear${provider[0].toUpperCase()}${provider.slice(1)}ApiKey`]: true,
                        })
                      }
                      className="rounded-lg border p-1.5 text-red-500 hover:bg-red-500/10 cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                      title={isVi ? "Xóa API key" : "Clear API key"}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
