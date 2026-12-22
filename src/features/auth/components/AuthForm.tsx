"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TranslationKey } from "@/lib/i18n/translations";
import { ApiClientError } from "@/shared/api/http-client";
import { confirmGoogleLinkApi, reloadSession, signIn } from "../api";
import type { RegistrationMode } from "../schemas";
import { AuthShell } from "./AuthShell";

const SERVER_ERROR_KEYS: Record<string, TranslationKey> = {
  invalid: "authInvalid",
  suspended: "authSuspended",
  invite_required: "authInviteRequired",
  invite_invalid: "authInviteInvalid",
  closed: "authClosed",
  unavailable: "authUnavailable",
  limited: "authLimited",
  invalid_password: "authInvalid",
  oauth_failed: "authOAuthError",
  oauth_cancelled: "authOAuthError",
  oauth_state: "authOAuthStateError",
  oauth_in_use: "authOAuthInUse",
  oauth_disabled: "authOAuthDisabled",
  oauth_no_email: "authOAuthError",
};

const STATUS_ERROR_KEYS: Record<number, TranslationKey> = {
  400: "authInput",
  401: "authInvalid",
  403: "authClosed",
  409: "authUnavailable",
  429: "authLimited",
};

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

const inputCls =
  "block mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors";

export function AuthForm({
  mode = "login",
  registrationMode,
  registrationOpen,
  googleEnabled = false,
  nextPath = "/",
  initialError,
  initialInviteCode = "",
  pendingGoogleLinkEmail,
}: {
  mode?: "login" | "register";
  registrationMode?: RegistrationMode;
  registrationOpen?: boolean;
  googleEnabled?: boolean;
  nextPath?: string;
  initialError?: string;
  initialInviteCode?: string;
  pendingGoogleLinkEmail?: string;
}) {
  const { t } = useApp();
  const effectiveRegMode: RegistrationMode =
    registrationMode ?? (registrationOpen === false ? "closed" : "open");
  const isRegister = mode === "register";
  const canRegister = effectiveRegMode !== "closed";
  const needsInvite = effectiveRegMode === "invite" || Boolean(initialInviteCode);

  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [length, setLength] = useState(0);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<TranslationKey | undefined>(
    initialError ? SERVER_ERROR_KEYS[initialError] || "authError" : undefined
  );

  async function submitLinkConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const res = await confirmGoogleLinkApi(String(data.get("password")));
      reloadSession(res.next || "/");
    } catch (err) {
      const code = err instanceof ApiClientError ? err.message : "";
      setError(
        SERVER_ERROR_KEYS[code] ||
          (err instanceof ApiClientError ? STATUS_ERROR_KEYS[err.status] : undefined) ||
          "authError"
      );
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    if (isRegister && data.get("confirm") !== data.get("password")) {
      setError("authPasswordMismatch");
      setBusy(false);
      return;
    }
    try {
      await signIn({
        action: isRegister ? "register" : "login",
        email: String(data.get("email")),
        password: String(data.get("password")),
        displayName: isRegister ? String(data.get("displayName") || "").trim() || undefined : undefined,
        inviteCode: isRegister ? String(data.get("inviteCode") || "").trim() || undefined : undefined,
        rememberMe,
      });
      reloadSession(nextPath || "/");
    } catch (err) {
      if (err instanceof ApiClientError) {
        const key = SERVER_ERROR_KEYS[err.message] || STATUS_ERROR_KEYS[err.status] || "authError";
        setError(key);
        if (err.status === 401) setVisible(false);
      } else {
        setError("authError");
      }
      setBusy(false);
    }
  }

  if (pendingGoogleLinkEmail) {
    return (
      <AuthShell>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          {t("authLinkGoogleTitle")}
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-text-secondary">
          {t("authLinkGoogleIntro")}
        </p>
        <p className="mt-2 text-xs font-medium text-text-primary">{pendingGoogleLinkEmail}</p>
        <form onSubmit={submitLinkConfirm} className="mt-5 space-y-4 text-[13px] font-medium text-text-secondary">
          <div>
            <label htmlFor="link-password">{t("authPassword")}</label>
            <input
              id="link-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className={inputCls}
            />
          </div>
          {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
          <button
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-[13.5px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
          >
            {t(busy ? "authWait" : "authLinkGoogleSubmit")} <ArrowRight size={15} />
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-text-secondary">
          <Link href="/login" className="font-medium text-accent hover:underline">
            {t("authBackToLogin")}
          </Link>
        </p>
      </AuthShell>
    );
  }

  const nextQuery = nextPath && nextPath !== "/" ? `?next=${encodeURIComponent(nextPath)}` : "";

  return (
    <AuthShell>
      <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
        {t(isRegister ? "authRegister" : "authWelcome")}
      </h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-text-secondary">
        {t(isRegister ? "authCreate" : "authIntro")}
      </p>

      {isRegister && effectiveRegMode === "closed" ? (
        <div className="mt-6 rounded-lg border border-border-subtle bg-bg-secondary p-4 text-sm text-text-secondary">
          <p>{t("authClosed")}</p>
          <Link href={`/login${nextQuery}`} className="mt-3 inline-block text-xs font-medium text-accent hover:underline">
            {t("authBackToLogin")}
          </Link>
        </div>
      ) : (
        <>
          {googleEnabled && !(isRegister && needsInvite) && (
            <>
              <a
                href={`/api/auth/google?mode=login${nextPath && nextPath !== "/" ? `&next=${encodeURIComponent(nextPath)}` : ""}`}
                className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-lg border border-border-strong bg-bg-secondary py-2.5 text-[13.5px] font-medium text-text-primary hover:bg-bg-hover transition-colors"
              >
                <GoogleIcon />
                {t("authContinueWithGoogle")}
              </a>
              <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-text-muted">
                <span className="h-px flex-1 bg-border-subtle" />
                {t("authOrContinueWith")}
                <span className="h-px flex-1 bg-border-subtle" />
              </div>
            </>
          )}

          <form onSubmit={submit} className={`${googleEnabled && !(isRegister && needsInvite) ? "" : "mt-6"} space-y-4 text-[13px] font-medium text-text-secondary`}>
            {isRegister && (
              <label className="block">
                {t("authDisplayNameOptional")}
                <input type="text" name="displayName" maxLength={80} autoComplete="name" className={inputCls} />
              </label>
            )}

            <label className="block">
              {t("authEmail")}
              <input type="email" name="email" required maxLength={254} autoComplete="email" className={inputCls} />
            </label>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password">{t("authPassword")}</label>
                {!isRegister && (
                  <Link href="/forgot-password" className="text-xs font-medium text-accent hover:underline">
                    {t("authForgotPassword")}
                  </Link>
                )}
              </div>
              <div className="relative">
                <input
                  key={String(isRegister)}
                  id="password"
                  name="password"
                  type={visible ? "text" : "password"}
                  required
                  onChange={event => setLength(event.target.value.length)}
                  onKeyUp={event => setCapsLock(event.getModifierState("CapsLock"))}
                  onBlur={() => setCapsLock(false)}
                  minLength={12}
                  maxLength={256}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  className={inputCls + " pr-11"}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 px-3.5 text-text-muted hover:text-text-primary cursor-pointer"
                  aria-label={t(visible ? "authHide" : "authShow")}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {capsLock && <p role="status" className="mt-1.5 text-xs text-danger">{t("authCapsLock")}</p>}
              {isRegister && (
                <>
                  <p aria-live="polite" className={`mt-1.5 text-xs font-normal ${length >= 12 ? "text-success" : "text-text-secondary"}`}>
                    {length >= 12 ? "✓ " : ""}{t("authLength")} {length > 0 && length < 12 && `(${length}/12)`}
                  </p>
                  <label className="mt-4 block">
                    {t("authConfirmPassword")}
                    <input type={visible ? "text" : "password"} name="confirm" required minLength={12} maxLength={256} autoComplete="new-password" className={inputCls} />
                  </label>
                </>
              )}
            </div>

            {isRegister && (needsInvite || initialInviteCode) && (
              <label className="block">
                {t("authInviteCode")}
                <input
                  type="text"
                  name="inviteCode"
                  required={needsInvite}
                  defaultValue={initialInviteCode}
                  maxLength={128}
                  className={inputCls + " font-mono text-xs"}
                />
              </label>
            )}

            <label className="flex items-center gap-2 text-xs font-normal text-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-border-subtle accent-accent"
                />
                {t("authRememberMe")}
            </label>

            {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}

            <button
              disabled={busy}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-[13.5px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              {t(busy ? "authWait" : isRegister ? "authRegister" : "authLogin")} <ArrowRight size={15} />
            </button>
          </form>

          {canRegister && (
            <p className="mt-5 text-center text-xs text-text-secondary">
              {t(isRegister ? "authExisting" : "authNew")}{" "}
              <Link
                href={`${isRegister ? "/login" : "/register"}${nextQuery}`}
                className="font-medium text-accent hover:underline"
              >
                {t(isRegister ? "authLogin" : "authRegister")}
              </Link>
            </p>
          )}
        </>
      )}
    </AuthShell>
  );
}
