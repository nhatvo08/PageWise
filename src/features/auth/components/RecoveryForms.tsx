"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TranslationKey } from "@/lib/i18n/translations";
import { ApiClientError } from "@/shared/api/http-client";
import { reloadSession, resendVerificationApi, signOut, forgotPasswordApi, resetPasswordApi, verifyEmailApi } from "../api";
import { AuthShell } from "./AuthShell";

const inputCls =
  "block mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors";

export function ForgotPasswordForm() {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ delivered: boolean } | null>(null);
  const [error, setError] = useState<TranslationKey | undefined>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setBusy(true);
    setError(undefined);
    try {
      const res = await forgotPasswordApi({ email });
      setDone({ delivered: res.delivered });
    } catch (err) {
      setError(err instanceof ApiClientError && err.status === 429 ? "authLimited" : "authError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="text-2xl font-semibold tracking-tight">{t("authForgotTitle")}</h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-text-secondary">
        {t("authForgotIntro")}
      </p>
      {done ? (
        <div className="mt-6 space-y-3 rounded-lg border border-border-subtle bg-bg-secondary p-4 text-xs text-text-secondary">
          <p className="flex items-start gap-2 text-text-primary font-medium">
            <CheckCircle2 size={16} className="shrink-0 text-accent mt-0.5" />
            {t("authForgotSent")}
          </p>
          {!done.delivered && <p className="text-text-muted">{t("authForgotConsoleNote")}</p>}
          <Link href="/login" className="inline-block font-medium text-accent hover:underline">
            {t("authBackToLogin")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 text-[13px] font-medium text-text-secondary">
          <label className="block">
            {t("authEmail")}
            <input type="email" name="email" required maxLength={254} autoComplete="email" className={inputCls} />
          </label>
          {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
          <button
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-[13.5px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
          >
            {t(busy ? "authWait" : "authForgotSubmit")} <ArrowRight size={15} />
          </button>
          <p className="text-center text-xs">
            <Link href="/login" className="font-medium text-accent hover:underline">
              {t("authBackToLogin")}
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useApp();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<TranslationKey | undefined>(
    token ? undefined : "authInvalidToken"
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const pw = String(data.get("password"));
    const confirm = String(data.get("confirm"));
    if (pw !== confirm) {
      setError("authPasswordMismatch");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await resetPasswordApi({ token, newPassword: pw });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError && err.status === 400
          ? "authInvalidToken"
          : "authError"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="text-2xl font-semibold tracking-tight">{t("authResetTitle")}</h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-text-secondary">
        {t("authResetIntro")}
      </p>
      {done ? (
        <div className="mt-6 space-y-3 rounded-lg border border-border-subtle bg-bg-secondary p-4 text-xs">
          <p className="flex items-start gap-2 font-medium text-text-primary">
            <CheckCircle2 size={16} className="shrink-0 text-accent mt-0.5" />
            {t("authResetDone")}
          </p>
          <Link href="/login" className="inline-block font-medium text-accent hover:underline">
            {t("authLogin")}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 text-[13px] font-medium text-text-secondary">
          <label className="block">
            {t("authNewPassword")}
            <input type="password" name="password" required minLength={12} maxLength={256} autoComplete="new-password" className={inputCls} />
          </label>
          <label className="block">
            {t("authConfirmPassword")}
            <input type="password" name="confirm" required minLength={12} maxLength={256} autoComplete="new-password" className={inputCls} />
          </label>
          <p className="text-xs font-normal text-text-muted">{t("authLength")}</p>
          {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
          <button
            disabled={busy || !token}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-[13.5px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
          >
            {t(busy ? "authWait" : "authResetSubmit")} <ArrowRight size={15} />
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmailPanel({
  token,
  mode,
  pendingEmail,
}: {
  token: string;
  mode: "verify" | "change-email";
  pendingEmail?: string;
}) {
  const { t } = useApp();
  const [status, setStatus] = useState<"ready" | "loading" | "ok" | "error" | "login">(
    token || pendingEmail ? "ready" : "error"
  );
  const [notice, setNotice] = useState<TranslationKey>();
  async function confirm() {
    setStatus("loading");
    try {
      await verifyEmailApi(token, mode);
      setStatus("ok");
    } catch (error) {
      setStatus(error instanceof ApiClientError && error.status === 401 ? "login" : "error");
    }
  }

  async function resend() {
    setStatus("loading");
    try {
      const result = await resendVerificationApi();
      setNotice(result.delivered ? "accVerifySent" : "accVerifyConsoleNote");
    } catch (error) {
      setNotice(error instanceof ApiClientError && error.status === 429 ? "authLimited" : "authError");
    } finally {
      setStatus("ready");
    }
  }

  return (
    <AuthShell>
      <h1 className="text-2xl font-semibold tracking-tight">{t("authVerifyTitle")}</h1>
      <div className="mt-6 space-y-4">
        {status === "ready" && (
          <div className="space-y-4 text-sm text-text-secondary">
            {pendingEmail && <p className="break-all font-medium text-text-primary">{pendingEmail}</p>}
            <p>{t(!token ? "authCheckInbox" : mode === "verify" ? "authConfirmVerify" : "authConfirmChange")}</p>
            <button type="button" onClick={token ? confirm : resend} className="w-full rounded-lg bg-accent px-4 py-3 font-semibold text-accent-foreground hover:bg-accent-hover">
              {t(token ? mode === "verify" ? "authVerifyTitle" : "accChangeEmail" : "accResendVerify")}
            </button>
            {notice && <p role="status">{t(notice)}</p>}
            {pendingEmail && <button className="text-accent hover:underline" onClick={() => signOut().then(() => reloadSession("/login")).catch(() => setNotice("authError"))}>{t("authLogout")}</button>}
          </div>
        )}
        {status === "login" && <p className="text-sm">{t("authVerifyLogin")} <a className="text-accent" href="/login">{t("authLogin")}</a></p>}
        {status === "loading" && (
          <p className="text-sm text-text-secondary">{t("authVerifying")}</p>
        )}
        {status === "ok" && (
          <div className="space-y-3 rounded-lg border border-border-subtle bg-bg-secondary p-4 text-sm">
            <p className="flex items-start gap-2 font-medium text-text-primary">
              <CheckCircle2 size={18} className="shrink-0 text-accent mt-0.5" />
              {t(mode === "change-email" ? "authEmailChangeDone" : "authVerifyDone")}
            </p>
            <a
              href={mode === "verify" ? "/" : "/login"}
              className="inline-flex items-center gap-1.5 font-medium text-xs text-accent hover:underline"
            >
              {t(mode === "verify" ? "authContinueApp" : "authLogin")} <ArrowRight size={14} />
            </a>
          </div>
        )}
        {status === "error" && (
          <div className="space-y-3 rounded-lg border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
            <p className="flex items-start gap-2 font-medium">
              <XCircle size={18} className="shrink-0 mt-0.5" />
              {t("authInvalidToken")}
            </p>
            <Link href={pendingEmail ? "/verify-email" : "/login"} className="inline-block text-xs font-medium text-text-primary hover:underline">
              {t(pendingEmail ? "accResendVerify" : "authBackToLogin")}
            </Link>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
