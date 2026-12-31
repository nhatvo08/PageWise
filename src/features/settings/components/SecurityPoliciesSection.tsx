"use client";

import { NetworkPolicyEditor, PrivacyPolicyEditor } from "./SecurityPolicyEditors";
import React, { useEffect, useState } from "react";
import {
  KeyRound,
  Lock,
} from "lucide-react";
import { fetchControlCenterSnapshotApi } from "../control-center-api";
import {
  type EncryptionKeyHealthDTO,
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

  const [keyHealth, setKeyHealth] = useState<EncryptionKeyHealthDTO | null>(null);

  useEffect(() => {
    void fetchControlCenterSnapshotApi()
      .then((snap) => setKeyHealth(snap.security.encryptionKey))
      .catch(() => setKeyHealth(null));
  }, []);

  const patch = (partial: Partial<SecurityPolicySettings>, immediate = false) => {
    onChange({ ...settings, ...partial }, immediate);
  };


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
      <NetworkPolicyEditor {...{ isVi, settings, patch }} />

      {/* Default Privacy, Upload Policy & Custom Redaction */}
      <PrivacyPolicyEditor {...{ isVi, settings, patch }} />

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
