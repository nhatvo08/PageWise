"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Download, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ApiClientError } from "@/shared/api/http-client";
import { deleteAccountApi, fetchAccountProfileApi, reloadSession } from "../api";
import type { AccountProfile } from "../schemas";

const inputCls =
  "mt-1.5 block w-full rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2 text-sm text-text-primary focus:border-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 transition-colors";

export function AccountDangerSection() {
  const { t } = useApp();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAccountProfileApi()
      .then((res) => { if (active) setProfile(res.profile); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  async function onDelete(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (confirmEmail.trim().toLowerCase() !== profile.email.toLowerCase()) {
      setError(t("accDeleteMismatch"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteAccountApi({
        confirmEmail: confirmEmail.trim(),
        password: profile.hasPassword ? password : undefined,
      });
      reloadSession("/login");
    } catch (err) {
      const code = err instanceof ApiClientError ? err.message : "";
      setError(
        code === "last_admin" ? t("accLastAdmin") : code === "invalid_password"
          ? t("accWrongPassword")
          : code === "email_mismatch"
            ? t("accDeleteMismatch")
            : t("authError")
      );
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">{t("accExportTitle")}</h2>
          <p className="mt-0.5 text-xs text-text-secondary">{t("accDangerSubtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href="/api/export?format=markdown"
            className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-bg-secondary px-3.5 py-2 text-xs font-medium hover:bg-bg-hover"
          >
            <Download size={14} />
            {t("accExportNotes")}
          </a>
          <a
            href="/api/export?format=apkg"
            className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-bg-secondary px-3.5 py-2 text-xs font-medium hover:bg-bg-hover"
          >
            <Download size={14} />
            {t("accExportCards")}
          </a>
        </div>
      </section>

      <section className="rounded-xl border border-danger/40 bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-danger">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold">{t("accDeleteTitle")}</h2>
            <p className="mt-0.5 text-xs text-text-secondary">{t("accDeleteWarning")}</p>
          </div>
        </div>

        <form onSubmit={onDelete} className="space-y-3 max-w-md">
          <label className="block text-xs font-medium text-text-secondary">
            {t("accDeleteConfirmEmail")} ({profile?.email || ""})
            <input
              type="email"
              required
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={profile?.email || ""}
              className={inputCls}
            />
          </label>
          {profile?.hasPassword && (
            <label className="block text-xs font-medium text-text-secondary">
              {t("accCurrentPassword")}
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className={inputCls}
              />
            </label>
          )}
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <button
            type="submit"
            disabled={busy || !profile}
            className="inline-flex items-center gap-2 rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <Trash2 size={14} />
            {t(busy ? "authWait" : "accDeleteButton")}
          </button>
        </form>
      </section>
    </div>
  );
}
