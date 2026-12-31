import { useMemo, useState } from "react";
import { CheckCircle2, EyeOff, Globe, Plus, Shield, Trash2, XCircle } from "lucide-react";
import {
  applyCustomRedactionPatterns, evaluateDomainAgainstNetworkPolicy,
  type OutboundNetworkPolicyMode, type SecurityPolicySettings,
} from "../governance-types";

interface PolicyEditorProps {
  isVi: boolean;
  settings: SecurityPolicySettings;
  patch: (partial: Partial<SecurityPolicySettings>, immediate?: boolean) => void;
}

export function NetworkPolicyEditor({ isVi, settings, patch }: PolicyEditorProps) {
  const [domainDraft, setDomainDraft] = useState("");
  const [testHost, setTestHost] = useState("en.wikipedia.org");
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

  const hostEval = useMemo(() => {
    const clean = testHost
      .trim()
      .replace(/^https?:\/\//, "")
      .split("/")[0]
      .split(":")[0];
    return evaluateDomainAgainstNetworkPolicy(clean, settings);
  }, [testHost, settings]);

  return (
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
  );
}

export function PrivacyPolicyEditor({ isVi, settings, patch }: PolicyEditorProps) {
  const [patternDraft, setPatternDraft] = useState("");
  const [testRedactionInput, setTestRedactionInput] = useState("");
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

  const redactedPreview = useMemo(
    () => applyCustomRedactionPatterns(testRedactionInput, settings.customRedactionPatterns),
    [testRedactionInput, settings.customRedactionPatterns]
  );

  return (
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
  );
}
