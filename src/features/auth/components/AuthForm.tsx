"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, BookMarked, Eye, EyeOff, Languages, LogOut, UserRound } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TranslationKey } from "@/lib/i18n/translations";
import { ApiClientError } from "@/shared/api/http-client";
import { reloadSession, signIn, signOut } from "../api";

const errors: Record<number, TranslationKey> = {
  400: "authInput", 401: "authInvalid", 409: "authUnavailable", 429: "authLimited",
};

export function AuthForm({ registrationOpen }: { registrationOpen: boolean }) {
  const { t, locale, setLocale } = useApp();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const input = "block mt-2 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-3 text-base outline-[var(--accent)]";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await signIn({
        action: register ? "register" : "login",
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      reloadSession();
    } catch (err) {
      setError(err instanceof ApiClientError ? errors[err.status] || "authError" : "authError");
      if (err instanceof ApiClientError && err.status === 401) setVisible(false);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-6 py-6 md:px-12">
        <div className="flex items-center gap-3 font-serif text-2xl font-semibold tracking-tight">
          <BookMarked className="h-10 w-10 rounded-xl bg-[var(--accent)] p-2.5 text-[var(--accent-foreground)]" />
          PageWise
        </div>
        <button type="button" onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
          aria-label={t("navSwitchLanguage")} className="flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium">
          <Languages size={16} />{locale.toUpperCase()}
        </button>
      </header>
      <section className="mx-auto my-auto grid w-full max-w-5xl items-center gap-16 px-6 pt-8 pb-24 md:grid-cols-2">
        <div className="hidden aspect-[4/5] overflow-hidden rounded-[2rem] bg-[#214c3e] md:block" aria-hidden="true">
          <svg viewBox="0 0 400 500" className="h-full w-full" fill="none">
            <circle cx="198" cy="209" r="132" fill="#376754" />
            <circle cx="208" cy="190" r="75" fill="#e8c584" />
            <path d="M0 226Q96 171 222 241T400 210V500H0Z" fill="#7f9b7b" />
            <path d="M0 260Q140 304 280 222T420 229V500H0Z" fill="#47735f" />
            <path d="M0 325Q108 229 269 303T400 296V500H0Z" fill="#193e35" />
            <path d="M46 352L184 404Q200 417 216 404L354 352L329 271H71Z" fill="#c67c45" />
            <path d="M52 344L200 401L348 344L321 254Q256 248 200 304Q145 248 79 254Z" fill="#efdabc" />
            <path d="M200 395Q159 337 59 331L83 237Q161 244 200 304Q244 244 317 237L341 331Q258 329 200 395Z" fill="#fcf4dd" />
            <path d="M200 304V394M84 237Q154 246 199 304M198 392Q245 321 329 320" stroke="#bfaa84" />
            <path d="M245 275L260 266L272 338L261 332L253 346Z" fill="#b45b38" />
            <path d="M84 116h24m-12-12v24M313 85h14m-7-7v14M277 143h20m-10-10v20" stroke="#fff6db" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <h1 className="font-serif text-4xl font-semibold tracking-tight">{t(register ? "authRegister" : "authWelcome")}</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">{t(register ? "authCreate" : "authIntro")}</p>
          <form onSubmit={submit} className="mt-8 space-y-5 text-sm font-medium">
            <label className="block">
              {t("authEmail")}
              <input type="email" name="email" required maxLength={254} autoComplete="email" className={input} />
            </label>
            <div>
              <label htmlFor="password">{t("authPassword")}</label>
              <div className="relative">
                <input key={String(register)} id="password" name="password" type={visible ? "text" : "password"}
                  required minLength={12} maxLength={256} autoComplete={register ? "new-password" : "current-password"}
                  className={input + " pr-12"} />
                <button type="button" className="absolute inset-y-0 right-0 px-4 text-[var(--text-secondary)]"
                  aria-label={t(visible ? "authHide" : "authShow")} onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {register && <p className="mt-2 text-xs font-normal text-[var(--text-secondary)]">{t("authLength")}</p>}
            </div>
            {error && <p role="alert" className="text-[var(--danger)]">{t(error)}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] disabled:opacity-60">
              {t(busy ? "authWait" : register ? "authRegister" : "authLogin")} <ArrowRight size={16} />
            </button>
          </form>
          {registrationOpen && <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
            {t(register ? "authExisting" : "authNew")}{" "}
            <button disabled={busy} className="font-semibold text-[var(--accent)] hover:underline"
              onClick={() => { setRegister(!register); setVisible(false); setError(undefined); }}>
              {t(register ? "authLogin" : "authRegister")}
            </button>
          </p>}
        </div>
      </section>
    </main>
  );
}

export function AccountMenu() {
  const { accountEmail, t } = useApp();
  const [failed, setFailed] = useState(false);
  if (!accountEmail) return null;
  return (
    <details className="relative" onKeyDown={e => { if (e.key === "Escape") e.currentTarget.open = false; }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
      <summary aria-label={t("authAccount")} title={accountEmail} className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <UserRound size={16} />
      </summary>
      <div className="absolute right-0 top-11 w-60 rounded-xl border bg-[var(--bg-elevated)] p-3 text-sm shadow-lg">
        <p className="mb-2 truncate" title={accountEmail}>{accountEmail}</p>
        <button className="flex w-full items-center gap-2 rounded-lg p-2 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
          onClick={() => signOut().then(reloadSession).catch(() => setFailed(true))}>
          <LogOut size={16} /> {t("authLogout")}
        </button>
        {failed && <p role="alert">{t("authError")}</p>}
      </div>
    </details>
  );
}
