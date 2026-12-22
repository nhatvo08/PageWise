"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BadgeCheck, MailWarning, Upload, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ApiClientError } from "@/shared/api/http-client";
import {
  fetchAccountProfileApi,
  resendVerificationApi,
  updateAccountProfileApi,
} from "../api";
import type { AccountProfile } from "../schemas";
import { MAX_AVATAR_BYTES } from "../schemas";
import { UserAvatar } from "./UserAvatar";

async function compressAvatarFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxSide = 256;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const quality of [0.85, 0.72, 0.55]) {
    const dataUrl = canvas.toDataURL("image/webp", quality);
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const approxBytes = Math.floor((base64.length * 3) / 4);
    if (approxBytes <= MAX_AVATAR_BYTES) return dataUrl;
  }
  return canvas.toDataURL("image/jpeg", 0.6);
}

const inputCls =
  "mt-1.5 block w-full rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2 text-sm text-text-primary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors";

export function AccountProfileSection() {
  const { t, locale, setAccount } = useApp();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchAccountProfileApi()
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setDisplayName(res.profile.displayName || "");
        setAvatar(res.profile.avatar);
      })
      .catch(() => {
        if (active) setMessage({ kind: "err", text: t("authError") });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [t]);

  async function onPickAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage({ kind: "err", text: t("accAvatarInvalid") });
      return;
    }
    try {
      const compressed = await compressAvatarFile(file);
      setAvatar(compressed);
      setMessage(null);
    } catch {
      setMessage({ kind: "err", text: t("accAvatarInvalid") });
    }
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await updateAccountProfileApi({
        displayName: displayName.trim() || null,
        avatar,
      });
      setProfile(res.profile);
      setAccount({
        id: res.profile.id,
        email: res.profile.email,
        displayName: res.profile.displayName,
        avatar: res.profile.avatar,
        role: res.profile.role,
        emailVerified: res.profile.emailVerified,
      });
      setMessage({ kind: "ok", text: t("accSaved") });
    } catch (err) {
      setMessage({
        kind: "err",
        text: err instanceof ApiClientError ? err.message : t("authError"),
      });
    } finally {
      setSaving(false);
    }
  }

  async function onResendVerify() {
    setResending(true);
    setMessage(null);
    try {
      const res = await resendVerificationApi();
      setMessage({
        kind: "ok",
        text: res.delivered ? t("accVerifySent") : t("accVerifyConsoleNote"),
      });
    } catch (err) {
      setMessage({
        kind: "err",
        text: err instanceof ApiClientError && err.status === 429 ? t("authLimited") : t("authError"),
      });
    } finally {
      setResending(false);
    }
  }

  if (loading || !profile) {
    return (
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-6 text-sm text-text-secondary">
        {loading ? t("authWait") : t("authError")}
      </section>
    );
  }

  const joinedDate = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US")
    : "—";

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-6">
      <div>
        <h2 className="text-base font-semibold">{t("accProfileTitle")}</h2>
        <p className="mt-0.5 text-xs text-text-secondary">{t("accProfileSubtitle")}</p>
      </div>

      <form onSubmit={onSave} className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar
            name={displayName || profile.displayName}
            email={profile.email}
            avatar={avatar}
            size="lg"
          />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-bg-hover cursor-pointer"
              >
                <Upload size={13} />
                {t("accAvatarUpload")}
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft cursor-pointer"
                >
                  <Trash2 size={13} />
                  {t("accAvatarRemove")}
                </button>
              )}
            </div>
            <p className="text-[11px] text-text-muted">{t("accAvatarHint")}</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={onPickAvatar}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-text-secondary">
            {t("authDisplayName")}
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              className={inputCls}
            />
          </label>
          <div className="text-xs font-medium text-text-secondary">
            <span>{t("authEmail")}</span>
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-secondary px-3.5 py-2 text-sm text-text-primary">
              <span className="truncate">{profile.email}</span>
              {profile.emailVerified ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                  <BadgeCheck size={12} /> {t("accVerified")}
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-500">
                  <MailWarning size={12} /> {t("accUnverified")}
                </span>
              )}
            </div>
          </div>
        </div>

        {!profile.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs">
            <span className="text-text-primary">{t("accUnverified")}</span>
            <button
              type="button"
              disabled={resending}
              onClick={onResendVerify}
              className="rounded-lg border border-amber-500/40 px-3 py-1.5 font-medium text-amber-500 hover:bg-amber-500/15 disabled:opacity-60 cursor-pointer"
            >
              {t(resending ? "authWait" : "accResendVerify")}
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-border-subtle bg-bg-secondary p-4 text-xs">
          <div>
            <span className="text-text-muted">{t("accRole")}</span>
            <div className="mt-0.5 font-medium text-text-primary">
              {profile.role === "admin" ? t("accRoleAdmin") : t("accRoleUser")}
            </div>
          </div>
          <div>
            <span className="text-text-muted">{t("accMemberSince")}</span>
            <div className="mt-0.5 font-medium text-text-primary">{joinedDate}</div>
          </div>
        </div>

        {message && (
          <p
            role={message.kind === "err" ? "alert" : "status"}
            className={`text-xs ${message.kind === "err" ? "text-danger" : "text-accent"}`}
          >
            {message.text}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
          >
            {t(saving ? "authWait" : "accSave")}
          </button>
        </div>
      </form>
    </section>
  );
}
