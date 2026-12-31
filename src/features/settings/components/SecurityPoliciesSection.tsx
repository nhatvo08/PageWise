"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Plus,
  Shield,
  Trash2,
  XCircle,
} from "lucide-react";
import { fetchControlCenterSnapshotApi } from "../control-center-api";
import {
  applyCustomRedactionPatterns,
  evaluateDomainAgainstNetworkPolicy,
  type EncryptionKeyHealthDTO,
  type OutboundNetworkPolicyMode,
  type SecurityPolicySettings,
} from "../governance-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface SecurityPoliciesSectionProps {
  locale: "vi" | "en";
  settings: SecurityPolicySettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: SecurityPolicySettings, immediate?: boolean) => void;
}

export function SecurityPoliciesSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: SecurityPoliciesSectionProps) {
  const isVi = locale === "vi";
  const [domainDraft, setDomainDraft] = useState("");
  const [testHost, setTestHost] = useState("en.wikipedia.org");
  const [patternDraft, setPatternDraft] = useState("");
  const [testRedactionInput, setTestRedactionInput] = useState("");
  const [keyHealth, setKeyHealth] = useState<EncryptionKeyHealthDTO | null>(null);

  useEffect(() => {
    void fetchControlCenterSnapshotApi()
      .then((snap) => setKeyHealth(snap.security.encryptionKey))
      .catch(() => setKeyHealth(null));
  }, []);

  const patch = (partial: Partial<SecurityPolicySettings>, immediate = false) => {
    onChange({ ...settings, ...partial }, immediate);
  };

  const addDomain = () => {
    const clean = domainDraft
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .split("/")[0]
      .trim();
    if (!clean || settings.networkDomains.includes(clean)) return;
    patch({ networkDomains: [...settings.networkDomains, clean] }, true);
    setDomainDraft("");
  };

  const removeDomain = (domain: string) => {
    patch(
      { networkDomains: settings.networkDomains.filter((d) => d !== domain) },
      true
    );
  };

  const addPattern = () => {
    const pat = patternDraft.trim();
    if (!pat || settings.customRedactionPatterns.includes(pat)) return;
    try {
      // Validate regex syntax before saving
      new RegExp(pat, "gi");
    } catch {
      return;
    }
    patch(
      { customRedactionPatterns: [...settings.customRedactionPatterns, pat] },
      true
    );
    setPatternDraft("");
  };

  const removePattern = (pat: string) => {
    patch(
      {
        customRedactionPatterns: settings.customRedactionPatterns.filter((p) => p !== pat),
      },
      true
    );
  };

  const hostEval = useMemo(() => {
    const clean = testHost
      .trim()
      .replace(/^https?:\/\//, "")
      .split("/")[0]
      .split(":")[0];
    return evaluateDomainAgainstNetworkPolicy(clean, settings);
  }, [testHost, settings]);

  const redactedPreview = useMemo(
    () => applyCustomRedactionPatterns(testRedactionInput, settings.customRedactionPatterns),
    [testRedactionInput, settings.customRedactionPatterns]
  );

  const masterLocks: Array<{
    key: "lockLocalRuntime" | "lockExternalMcp" | "lockWebCapture" | "lockDebugPayloadLogging";
    labelVi: string;
    labelEn: string;
    descVi: string;
    descEn: string;
  }> = [
    {
      key: "lockLocalRuntime",
      labelVi: "Khóa tổng Local Runtime / CLI",
      labelEn: "Master Lock: Local Runtime / CLI",
      descVi: "Cấm bật Local Shell/Node/Python runtime từ mọi màn hình (kể cả /chat).",
      descEn: "Prevents enabling Local Shell/Node/Python runtime anywhere (including /chat).",
    },
    {
      key: "lockExternalMcp",
      labelVi: "Khóa tổng External MCP Servers",
      labelEn: "Master Lock: External MCP Servers",
      descVi: "Chặn kiểm tra & kết nối tới các máy chủ MCP bên ngoài ở tầng API.",
      descEn: "Blocks testing and calling external MCP servers at the API layer.",
    },
    {
      key: "lockWebCapture",
      labelVi: "Khóa tổng Web Capture / Nhập URL",
      labelEn: "Master Lock: Web Capture / URL Import",
      descVi: "Tắt hoàn toàn tính năng tải bài web và diễn đàn từ Internet.",
      descEn: "Disables importing external web articles and forum threads.",
    },
    {
      key: "lockDebugPayloadLogging",
      labelVi: "Khóa tổng Debug Payload Logging",
      labelEn: "Master Lock: Debug Payload Logging",
      descVi: "Ép tắt lưu nội dung prompt/response trong nhật ký AI để bảo mật tuyệt đối.",
      descEn: "Forces prompt/response debug logging off to protect sensitive content.",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Master Capability Kill-Switches */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Lock className="h-5 w-5 mt-0.5 text-accent shrink-0" />
            <div>
              <h2 className="text-base font-semibold">
                {isVi ? "Khóa Tổng Chính sách (Master Capability Kill-Switches)" : "Master Capability Kill-Switches"}
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                {isVi
                  ? "Các khóa cấp cao nhất chỉ có trong /settings. Khi bật, máy chủ thực thi chặn trực tiếp dù các màn hình con cố kích hoạt."
                  : "Top-level policy locks exclusive to /settings. Enforced directly on the server even if sub-pages attempt to enable them."}
              </p>
            </div>
          </div>
          <SaveStatusBadge status={saveStatus} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {masterLocks.map((item) => {
            const locked = settings[item.key];
            return (
              <label
                key={item.key}
                className="flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: locked ? "var(--danger)" : "var(--border-subtle)",
                }}
              >
                <input
                  type="checkbox"
                  checked={locked}
                  onChange={(e) => patch({ [item.key]: e.target.checked }, true)}
                  className="mt-0.5 accent-[var(--danger)]"
                />
                <span>
                  <span className="font-semibold block">{isVi ? item.labelVi : item.labelEn}</span>
                  <span className="block mt-0.5 text-[11px] text-text-muted">
                    {isVi ? item.descVi : item.descEn}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Outbound Network Domain Policy */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-semibold">
            {isVi ? "Chính sách Tên miền Mạng ngoài (safe-fetch.ts)" : "Outbound Network Domain Policy (safe-fetch.ts)"}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Chế độ lọc tên miền" : "Domain filter mode"}
            </span>
            <select
              value={settings.networkPolicyMode}
              onChange={(e) =>
                patch({ networkPolicyMode: e.target.value as OutboundNetworkPolicyMode }, true)
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5"
            >
              <option value="open">{isVi ? "Mở (Chỉ áp dụng SSRF Guard chuẩn)" : "Open (Standard SSRF Guard only)"}</option>
              <option value="denylist">{isVi ? "Danh sách chặn (Denylist)" : "Denylist (Block listed domains)"}</option>
              <option value="allowlist">{isVi ? "Danh sách cho phép (Allowlist nghiêm ngặt)" : "Allowlist (Permit ONLY listed domains)"}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Giới hạn dung lượng tải ngoài (MiB, 1–50)" : "Max external HTTP response (MiB, 1–50)"}
            </span>
            <input
              type="number"
              min={1}
              max={50}
              value={settings.maxExternalFetchMb}
              onChange={(e) =>
                patch({
                  maxExternalFetchMb: Math.max(1, Math.min(50, Math.trunc(Number(e.target.value) || 20))),
                })
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <input
            type="text"
            value={domainDraft}
            onChange={(e) => setDomainDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDomain(); } }}
            placeholder={isVi ? "VD: wikipedia.org hoặc *.edu" : "e.g. wikipedia.org or *.edu"}
            className="flex-1 min-w-[180px] rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
          />
          <button
            type="button"
            onClick={addDomain}
            disabled={!domainDraft.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-foreground disabled:opacity-40"
          >
            <Plus size={13} />
            <span>{isVi ? "Thêm miền" : "Add domain"}</span>
          </button>
        </div>

        {settings.networkDomains.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {settings.networkDomains.map((d) => (
              <span
                key={d}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-primary px-2.5 py-1 text-xs font-mono"
              >
                <span>{d}</span>
                <button
                  type="button"
                  onClick={() => removeDomain(d)}
                  className="text-danger hover:opacity-75"
                  aria-label={isVi ? `Xóa ${d}` : `Remove ${d}`}
                >
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Live Domain Tester */}
        <div className="rounded-lg border border-border-subtle bg-bg-primary p-3 space-y-2 text-xs">
          <div className="font-medium text-text-secondary">
            {isVi ? "Kiểm thử nhanh chính sách tên miền" : "Live domain policy tester"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={testHost}
              onChange={(e) => setTestHost(e.target.value)}
              placeholder="en.wikipedia.org"
              className="flex-1 min-w-[160px] rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1 font-mono"
            />
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold"
              style={{
                backgroundColor: hostEval.allowed ? "var(--success-soft)" : "var(--danger-soft)",
                color: hostEval.allowed ? "var(--success)" : "var(--danger)",
              }}
            >
              {hostEval.allowed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
              <span>
                {hostEval.allowed
                  ? isVi
                    ? "Được phép"
                    : "Allowed"
                  : isVi
                    ? "Bị chặn"
                    : "Blocked"}
                {hostEval.matchedRule ? ` (${hostEval.matchedRule})` : ""}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Default Privacy, Upload Policy & Custom Redaction */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-semibold">
            {isVi ? "Quyền riêng tư mặc định, Tải lên & Mẫu ẩn bí mật" : "Default Privacy, Upload Policy & Secret Redaction"}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Phạm vi riêng tư mặc định cho mục mới" : "Default privacy scope for new entities"}
            </span>
            <select
              value={settings.defaultEntityPrivacy}
              onChange={(e) =>
                patch(
                  { defaultEntityPrivacy: e.target.value === "local_only" ? "local_only" : "standard" },
                  true
                )
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5"
            >
              <option value="standard">{isVi ? "Tiêu chuẩn (Standard)" : "Standard"}</option>
              <option value="local_only">{isVi ? "Chỉ cục bộ (Local-Only)" : "Local-Only"}</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Giới hạn tải lên tệp (MiB, 5–250)" : "Upload size policy (MiB, 5–250)"}
            </span>
            <input
              type="number"
              min={5}
              max={250}
              value={settings.maxUploadMb}
              onChange={(e) =>
                patch({
                  maxUploadMb: Math.max(5, Math.min(250, Math.trunc(Number(e.target.value) || 50))),
                })
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="space-y-2 text-xs pt-2 border-t border-border-subtle">
          <div className="flex items-center gap-1.5 font-medium text-text-secondary">
            <EyeOff size={13} />
            <span>
              {isVi
                ? "Mẫu Regex ẩn bí mật bổ sung (áp dụng cho AI Logs & Audit)"
                : "Custom Secret Redaction Regex Patterns (applied to AI Logs & Audit)"}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={patternDraft}
              onChange={(e) => setPatternDraft(e.target.value)}
              placeholder={isVi ? "VD: INTERNAL-[0-9]{6}" : "e.g. INTERNAL-[0-9]{6}"}
              className="flex-1 min-w-[180px] rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
            <button
              type="button"
              onClick={addPattern}
              disabled={!patternDraft.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-foreground disabled:opacity-40"
            >
              <Plus size={13} />
              <span>{isVi ? "Thêm mẫu" : "Add pattern"}</span>
            </button>
          </div>

          {settings.customRedactionPatterns.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {settings.customRedactionPatterns.map((p) => (
                <span
                  key={p}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-primary px-2.5 py-1 font-mono"
                >
                  <span>{p}</span>
                  <button
                    type="button"
                    onClick={() => removePattern(p)}
                    className="text-danger"
                    aria-label={isVi ? `Xóa mẫu ${p}` : `Remove pattern ${p}`}
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <input
              type="text"
              value={testRedactionInput}
              onChange={(e) => setTestRedactionInput(e.target.value)}
              placeholder={isVi ? "Nhập thử chuỗi để kiểm tra che bí mật..." : "Test input to verify redaction..."}
              className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
            />
            <div className="rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 font-mono text-text-secondary truncate">
              {redactedPreview || (isVi ? "Kết quả sau khi che..." : "Redacted output...")}
            </div>
          </div>
        </div>
      </section>

      {/* Encryption Key (.secret) Health Inspector */}
      {keyHealth && (
        <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold">
              {isVi ? "Trạng thái Khóa mã hóa (.secret)" : "Encryption Key (.secret) Health"}
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-border-subtle bg-bg-primary p-2.5">
              <div className="text-[11px] text-text-muted">{isVi ? "Trạng thái" : "Status"}</div>
              <div className="mt-0.5 font-semibold">
                {keyHealth.exists && keyHealth.validLength
                  ? isVi ? "Hợp lệ" : "Healthy"
                  : isVi ? "Chưa khởi tạo" : "Not initialized"}
              </div>
            </div>
            <div className="rounded-lg border border-border-subtle bg-bg-primary p-2.5">
              <div className="text-[11px] text-text-muted">{isVi ? "Nguồn khóa" : "Key source"}</div>
              <div className="mt-0.5 font-mono">{keyHealth.envOverride ? "ENV" : ".secret"}</div>
            </div>
            <div className="rounded-lg border border-border-subtle bg-bg-primary p-2.5">
              <div className="text-[11px] text-text-muted">SHA-256 Fingerprint</div>
              <div className="mt-0.5 font-mono">{keyHealth.fingerprint || "—"}</div>
            </div>
            <div className="rounded-lg border border-border-subtle bg-bg-primary p-2.5">
              <div className="text-[11px] text-text-muted">{isVi ? "Thư mục dữ liệu" : "Data root"}</div>
              <div className="mt-0.5 font-mono truncate">{keyHealth.dataDirBasename}</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
