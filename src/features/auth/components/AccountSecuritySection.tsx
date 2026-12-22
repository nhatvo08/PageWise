"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Laptop, Mail, Unlink, Link2, LogOut } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ApiClientError } from "@/shared/api/http-client";
import {
  changePasswordApi,
  fetchAccountProfileApi,
  fetchSessionsApi,
  requestEmailChangeApi,
  revokeOtherSessionsApi,
  revokeSessionApi,
  setPasswordApi,
  unlinkGoogleApi,
} from "../api";
import type { AccountProfile, SessionInfo } from "../schemas";

const inputCls =
  "mt-1.5 block w-full rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2 text-sm text-text-primary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors";

export function AccountSecuritySection() {
  const { t, locale } = useApp();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ scope: string; kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        fetchAccountProfileApi(),
        fetchSessionsApi(),
      ]);
      setProfile(pRes.profile);
      setSessions(sRes.sessions);
    } catch {
      setMsg({ scope: "sessions", kind: "err", text: t("authError") });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  async function onSubmitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    const confirmPassword = String(data.get("confirmPassword") || "");
    if (newPassword !== confirmPassword) {
      setMsg({ scope: "password", kind: "err", text: t("authPasswordMismatch") });
      return;
    }
    setBusy("password");
    setMsg(null);
    try {
      if (profile?.hasPassword) {
        await changePasswordApi({ currentPassword, newPassword });
        setMsg({ scope: "password", kind: "ok", text: t("accPasswordChanged") });
      } else {
        await setPasswordApi({ newPassword });
        setMsg({ scope: "password", kind: "ok", text: t("accPasswordSet") });
      }
      form.reset();
      await load();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.message : "";
      setMsg({
        scope: "password",
        kind: "err",
        text: code === "invalid_password" ? t("accWrongPassword") : t("authError"),
      });
    } finally {
      setBusy(null);
    }
  }

  async function onSubmitEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy("email");
    setMsg(null);
    try {
      const res = await requestEmailChangeApi({
        newEmail: String(data.get("newEmail")),
        currentPassword: profile?.hasPassword ? String(data.get("currentPassword") || "") : undefined,
      });
      setMsg({
        scope: "email",
        kind: "ok",
        text: res.delivered ? t("accEmailChangeSent") : t("accVerifyConsoleNote"),
      });
      form.reset();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.message : "";
      const text =
        code === "invalid_password"
          ? t("accWrongPassword")
          : code === "same_email"
            ? t("accEmailSame")
            : code === "unavailable"
              ? t("authUnavailable")
              : t("authError");
      setMsg({ scope: "email", kind: "err", text });
    } finally {
      setBusy(null);
    }
  }

  async function onUnlinkGoogle() {
    setBusy("google");
    setMsg(null);
    try {
      await unlinkGoogleApi();
      await load();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.message : "";
      setMsg({
        scope: "google",
        kind: "err",
        text: code === "password_required_before_unlink" ? t("accUnlinkNeedsPassword") : t("authError"),
      });
    } finally {
      setBusy(null);
    }
  }

  async function onRevokeOne(id: string) {
    setBusy(`s:${id}`);
    try {
      await revokeSessionApi(id);
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function onRevokeOthers() {
    setBusy("revoke-others");
    try {
      await revokeOtherSessionsApi();
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading || !profile) {
    return (
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-6 text-sm text-text-secondary">
        {loading ? t("authWait") : t("authError")}
      </section>
    );
  }

  const fmt = (ts: number) =>
    ts ? new Date(ts).toLocaleString(locale === "vi" ? "vi-VN" : "en-US") : "—";

  const showMsg = (scope: string) =>
    msg?.scope === scope ? (
      <p className={`text-xs ${msg.kind === "err" ? "text-danger" : "text-accent"}`}>{msg.text}</p>
    ) : null;

  return (
    <div className="space-y-5">
      {/* Password */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <KeyRound size={18} className="mt-0.5 text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold">
              {profile.hasPassword ? t("accChangePassword") : t("accSetPassword")}
            </h2>
            {!profile.hasPassword && (
              <p className="mt-0.5 text-xs text-text-secondary">{t("accSetPasswordHint")}</p>
            )}
          </div>
        </div>
        <form onSubmit={onSubmitPassword} className="space-y-3 max-w-md">
          {profile.hasPassword && (
            <label className="block text-xs font-medium text-text-secondary">
              {t("accCurrentPassword")}
              <input type="password" name="currentPassword" required autoComplete="current-password" className={inputCls} />
            </label>
          )}
          <label className="block text-xs font-medium text-text-secondary">
            {t("authNewPassword")}
            <input type="password" name="newPassword" required minLength={12} maxLength={256} autoComplete="new-password" className={inputCls} />
          </label>
          <label className="block text-xs font-medium text-text-secondary">
            {t("authConfirmPassword")}
            <input type="password" name="confirmPassword" required minLength={12} maxLength={256} autoComplete="new-password" className={inputCls} />
          </label>
          <p className="text-[11px] text-text-muted">{t("authLength")}</p>
          {showMsg("password")}
          <button
            type="submit"
            disabled={busy === "password"}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
          >
            {t(busy === "password" ? "authWait" : profile.hasPassword ? "accChangePassword" : "accSetPassword")}
          </button>
        </form>
      </section>

      {/* Email Change */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Mail size={18} className="mt-0.5 text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold">{t("accChangeEmail")}</h2>
            <p className="mt-0.5 text-xs text-text-secondary">{profile.email}</p>
          </div>
        </div>
        <form onSubmit={onSubmitEmail} className="space-y-3 max-w-md">
          <label className="block text-xs font-medium text-text-secondary">
            {t("accNewEmail")}
            <input type="email" name="newEmail" required maxLength={254} autoComplete="email" className={inputCls} />
          </label>
          {profile.hasPassword && (
            <label className="block text-xs font-medium text-text-secondary">
              {t("accCurrentPassword")}
              <input type="password" name="currentPassword" required autoComplete="current-password" className={inputCls} />
            </label>
          )}
          {showMsg("email")}
          <button
            type="submit"
            disabled={busy === "email"}
            className="rounded-lg border border-border-strong bg-bg-secondary px-4 py-2 text-xs font-semibold hover:bg-bg-hover disabled:opacity-60 cursor-pointer"
          >
            {t(busy === "email" ? "authWait" : "accChangeEmail")}
          </button>
        </form>
      </section>

      {/* Connected Accounts (Google) */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-semibold">{t("accConnectedAccounts")}</h2>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-secondary px-4 py-3 text-xs">
          <div>
            <div className="font-semibold text-text-primary">Google</div>
            <div className="text-text-muted">
              {profile.googleLinked
                ? `${t("accGoogleLinked")} (${profile.googleEmail})`
                : profile.googleEnabled
                  ? t("accGoogleNotLinked")
                  : t("authOAuthDisabled")}
            </div>
          </div>
          {profile.googleLinked ? (
            <button
              type="button"
              disabled={busy === "google"}
              onClick={onUnlinkGoogle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-1.5 font-medium text-danger hover:bg-danger-soft disabled:opacity-60 cursor-pointer"
            >
              <Unlink size={13} />
              {t("accUnlinkGoogle")}
            </button>
          ) : profile.googleEnabled ? (
            <a
              href="/api/auth/google?mode=link&next=/settings?tab=account-security"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-bg-elevated px-3 py-1.5 font-medium hover:bg-bg-hover"
            >
              <Link2 size={13} />
              {t("accLinkGoogle")}
            </a>
          ) : null}
        </div>
        {showMsg("google")}
      </section>

      {/* Sessions */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Laptop size={18} className="mt-0.5 text-accent shrink-0" />
            <div>
              <h2 className="text-base font-semibold">{t("accSessionsTitle")}</h2>
              <p className="mt-0.5 text-xs text-text-secondary">{sessions.length}</p>
            </div>
          </div>
          {sessions.length > 1 && (
            <button
              type="button"
              disabled={busy === "revoke-others"}
              onClick={onRevokeOthers}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-bg-secondary px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-60 cursor-pointer"
            >
              <LogOut size={13} />
              {t("accRevokeOthers")}
            </button>
          )}
        </div>
        {showMsg("sessions")}
        <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {sessions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-medium text-text-primary">
                  <span>{s.deviceLabel}</span>
                  {s.current && (
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                      {t("accCurrentSession")}
                    </span>
                  )}
                </div>
                <div className="text-text-muted">
                  IP: {s.ip} · {t("accLastSeen")}: {fmt(s.lastSeenAt)} · {t("accExpires")}: {fmt(s.expires)}
                </div>
              </div>
              {!s.current && (
                <button
                  type="button"
                  disabled={busy === `s:${s.id}`}
                  onClick={() => onRevokeOne(s.id)}
                  className="rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-medium text-danger hover:bg-danger-soft disabled:opacity-60 cursor-pointer"
                >
                  {t("accRevoke")}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
