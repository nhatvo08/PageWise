"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ExternalLink, Search, Settings } from "lucide-react";
import {
  buildExternalSettingsHref,
  EXTERNAL_SETTINGS_DIRECTORY,
  type ExternalSettingsDestination,
} from "./ExternalSettingsLinkBar";

interface ChatSettingsExternalTabProps {
  locale: "vi" | "en";
  activeSessionId?: string | null;
  onNavigateExternal?: () => void;
}

const GROUPS: Array<{
  id: ExternalSettingsDestination["group"];
  labelVi: string;
  labelEn: string;
}> = [
  { id: "ai", labelVi: "AI, Mô hình & Routing toàn hệ thống", labelEn: "System AI, Models & Routing" },
  { id: "learning", labelVi: "Học tập, RAG & Kho tri thức", labelEn: "Learning, RAG & Knowledge" },
  { id: "system", labelVi: "Giao diện, Phím tắt, Chẩn đoán & Dữ liệu", labelEn: "UI, Keybindings, Diagnostics & Data" },
];

export function ChatSettingsExternalTab({
  locale,
  activeSessionId,
  onNavigateExternal,
}: ChatSettingsExternalTabProps) {
  const isVi = locale === "vi";
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EXTERNAL_SETTINGS_DIRECTORY;
    return EXTERNAL_SETTINGS_DIRECTORY.filter(
      (item) =>
        item.labelVi.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.descVi.toLowerCase().includes(q) ||
        item.descEn.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  const overviewHref = buildExternalSettingsHref("overview", {
    sessionId: activeSessionId,
    chatTab: "external",
  });

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Settings className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            <span>
              {isVi
                ? "Liên kết trực tiếp tới Cài đặt hệ thống (/settings)"
                : "Direct Links to Global Settings Hub (/settings)"}
            </span>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Mở cùng tab sẽ tự hiển thị thanh '← Quay lại Chat AI' ở đầu trang /settings để bạn quay lại đúng phiên này. Hoặc nhấn biểu tượng mở tab mới ở góc mỗi thẻ."
              : "Opening in the same tab shows a '← Back to AI Chat' bar inside /settings to return right back to this session. Or use the new-tab icon on any card."}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href={overviewHref}
            onClick={onNavigateExternal}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <span>{isVi ? "Mở tổng quan Settings" : "Open Settings Overview"}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <a
            href={overviewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border p-1.5 transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            title={isVi ? "Mở trong tab mới" : "Open in new tab"}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Filter input */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isVi
              ? "Lọc trang cài đặt ngoài (vd: RAG, FSRS, JSON, Backup, Keybindings)..."
              : "Filter external settings pages (e.g. RAG, FSRS, JSON, Backup, Keybindings)..."
          }
          className="w-full rounded-xl border pl-9 pr-3 py-2 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      </div>

      {/* Grouped Directory Cards */}
      {GROUPS.map((group) => {
        const items = filtered.filter((d) => d.group === group.id);
        if (items.length === 0) return null;
        return (
          <section key={group.id} className="space-y-2.5">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {isVi ? group.labelVi : group.labelEn}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {items.map((item) => {
                const href = buildExternalSettingsHref(item.tab, {
                  sessionId: activeSessionId,
                  chatTab: "external",
                });
                return (
                  <div
                    key={item.tab}
                    className="group rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 transition-colors hover:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <Link
                      href={href}
                      onClick={onNavigateExternal}
                      className="min-w-0 flex-1 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold group-hover:text-[var(--accent)] transition-colors">
                        <span className="truncate">{isVi ? item.labelVi : item.labelEn}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      </div>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {isVi ? item.descVi : item.descEn}
                      </p>
                    </Link>

                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border p-1.5 shrink-0 transition-colors hover:bg-[var(--bg-secondary)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                      title={isVi ? "Mở trong tab mới" : "Open in new tab"}
                      aria-label={`${isVi ? "Mở trong tab mới" : "Open in new tab"}: ${
                        isVi ? item.labelVi : item.labelEn
                      }`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
