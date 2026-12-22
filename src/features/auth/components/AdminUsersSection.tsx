"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Plus, ShieldCheck, Ticket } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  createInviteApi,
  fetchAdminOverviewApi,
  revokeInviteApi,
  updateAdminUserApi,
  updateRegistrationModeApi,
} from "../api";
import type { AdminUpdateUserInput, AdminUserSummary, InviteSummary, RegistrationMode } from "../schemas";
import { AdminUserList } from "./AdminUserList";

const inputCls =
  "block w-full rounded-lg border border-border-subtle bg-bg-secondary px-3 py-2 text-xs text-text-primary focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

export function AdminUsersSection() {
  const { t, locale } = useApp();
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [invites, setInvites] = useState<InviteSummary[]>([]);
  const [mode, setMode] = useState<RegistrationMode>("open");
  const [search, setSearch] = useState("");
  const requestId = useRef(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async (q = "") => {
    try {
      const id = ++requestId.current;
      const res = await fetchAdminOverviewApi(q, page);
      if (id !== requestId.current) return;
      setHasMore(res.hasMore);
      setUsers(res.users);
      setInvites(res.invites);
      setMode(res.registrationMode);
      setError(null);
    } catch {
      setError(t("authError"));
    } finally {
      setLoading(false);
    }
  }, [t, page]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(search); }, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  async function onChangeMode(next: RegistrationMode) {
    setBusy("mode");
    try {
      const res = await updateRegistrationModeApi(next);
      setMode(res.registrationMode);
    } catch {
      setError(t("authError"));
    } finally {
      setBusy(null);
    }
  }

  async function onUpdateUser(id: string, patch: AdminUpdateUserInput) {
    setBusy(`u:${id}`);
    try {
      await updateAdminUserApi(id, patch);
      await load(search);
    } catch {
      setError(t("authError"));
    } finally {
      setBusy(null);
    }
  }

  async function onCreateInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy("invite");
    try {
      const email = String(data.get("email") || "").trim() || null;
      const role = "user";
      const maxUses = Number(data.get("maxUses") || 1);
      const expiresInDays = Number(data.get("expiresInDays") || 7);
      const res = await createInviteApi({ email, role, maxUses, expiresInDays });
      setCreatedCode(res.code);
      setCopied(false);
      form.reset();
      await load(search);
    } catch {
      setError(t("authError"));
    } finally {
      setBusy(null);
    }
  }

  async function onRevokeInvite(id: string) {
    setBusy(`i:${id}`);
    try {
      await revokeInviteApi(id);
      setCreatedCode(null);
      await load(search);
    } catch {
      setError(t("authError"));
    } finally {
      setBusy(null);
    }
  }

  const inviteUrl = createdCode && typeof window !== "undefined"
    ? `${window.location.origin}/register?invite=${encodeURIComponent(createdCode)}`
    : createdCode || "";

  const fmtDate = (ts: number) =>
    ts ? new Date(ts).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US") : "—";

  if (loading) {
    return (
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-6 text-sm text-text-secondary">
        {t("authWait")}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-2.5 text-xs text-danger">
          {error}
        </div>
      )}

      {/* Registration Mode */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={18} className="mt-0.5 text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold">{t("adminTitle")}</h2>
            <p className="mt-0.5 text-xs text-text-secondary">{t("adminSubtitle")}</p>
          </div>
        </div>
        <div className="space-y-2">
          <div className="text-xs font-medium text-text-secondary">{t("adminRegMode")}</div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["open", "adminModeOpen"],
                ["invite", "adminModeInvite"],
                ["closed", "adminModeClosed"],
              ] as const
            ).map(([value, key]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                disabled={busy !== null}
                onClick={() => onChangeMode(value)}
                className={`rounded-lg border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  mode === value
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border-subtle bg-bg-secondary text-text-secondary hover:text-text-primary"
                }`}
              >
                {t(key)}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Invites */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Ticket size={17} className="text-accent" />
          <h2 className="text-base font-semibold">{t("adminInvitesTitle")}</h2>
        </div>

        <form onSubmit={onCreateInvite} className="grid gap-3 sm:grid-cols-4 items-end">
          <label className="text-[11px] font-medium text-text-secondary sm:col-span-2">
            {t("adminInviteEmailOptional")}
            <input type="email" name="email" maxLength={254} className={inputCls + " mt-1"} />
          </label>
          <label className="text-[11px] font-medium text-text-secondary">
            {t("adminInviteMaxUses")}
            <input type="number" name="maxUses" min={1} max={100} defaultValue={1} className={inputCls + " mt-1"} />
          </label>
          <label className="text-[11px] font-medium text-text-secondary">
            {t("adminInviteDays")}
            <input type="number" name="expiresInDays" min={1} max={365} defaultValue={7} className={inputCls + " mt-1"} />
          </label>
          <button
            type="submit"
            disabled={busy === "invite"}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60 cursor-pointer sm:col-span-4 sm:justify-self-start"
          >
            <Plus size={14} />
            {t("adminCreateInvite")}
          </button>
        </form>

        {createdCode && (
          <div className="rounded-lg border border-accent/40 bg-accent-soft p-3 text-xs space-y-2">
            <div className="font-medium text-text-primary">{t("adminInviteCreated")}</div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-0 truncate rounded bg-bg-elevated px-2.5 py-1.5 font-mono text-[11px]">
                {inviteUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteUrl).then(() => setCopied(true)).catch(() => {});
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-bg-elevated px-2.5 py-1.5 font-medium cursor-pointer"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {t(copied ? "adminCopied" : "adminCopy")}
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle text-xs">
          {invites.length === 0 ? (
            <p className="px-4 py-3 text-text-muted">{t("adminNoInvites")}</p>
          ) : (
            invites.map((inv) => {
              const expired = inv.expires <= Date.now();
              const usedUp = inv.uses >= inv.maxUses;
              const inactive = Boolean(inv.revokedAt) || expired || usedUp;
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0 break-all space-y-0.5">
                    <div className="font-medium text-text-primary">
                      {inv.email || t("adminAnyEmail")} · {t(inv.role === "admin" ? "accRoleAdmin" : "accRoleUser")}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {t("adminInviteUsed")}: {inv.uses}/{inv.maxUses} · {t("accExpires")}: {fmtDate(inv.expires)}
                    </div>
                  </div>
                  {inv.revokedAt ? (
                    <span className="text-[11px] text-text-muted">{t("adminInviteRevoked")}</span>
                  ) : expired ? (
                    <span className="text-[11px] text-text-muted">{t("adminInviteExpired")}</span>
                  ) : !inactive ? (
                    <button
                      type="button"
                      disabled={busy === `i:${inv.id}`}
                      onClick={() => onRevokeInvite(inv.id)}
                      className="rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] text-danger hover:bg-danger-soft cursor-pointer"
                    >
                      {t("adminRevokeInvite")}
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      <AdminUserList
        users={users} busy={busy !== null} search={search} page={page} hasMore={hasMore}
        onSearch={q => { setPage(0); setSearch(q); }} setPage={setPage} onUpdate={onUpdateUser}
      />
    </div>
  );
}
