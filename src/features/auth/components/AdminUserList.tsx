"use client";

import { useState } from "react";
import { Search, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import type { AdminUpdateUserInput, AdminUserSummary } from "../schemas";
import { UserAvatar } from "./UserAvatar";

interface Props {
  users: AdminUserSummary[];
  busy: boolean;
  search: string;
  page: number;
  hasMore: boolean;
  onSearch: (value: string) => void;
  setPage: (page: number) => void;
  onUpdate: (id: string, patch: AdminUpdateUserInput) => Promise<void>;
}

export function AdminUserList({ users, busy, search, page, hasMore, onSearch, setPage, onUpdate }: Props) {
  const { account, t, locale } = useApp();
  const [pending, setPending] = useState<{ user: AdminUserSummary; patch: AdminUpdateUserInput }>();
  const patch = pending?.patch;
  const action = patch?.revokeSessions ? "adminSignOut" : patch?.role === "admin" ? "adminMakeAdmin"
    : patch?.role === "user" ? "adminMakeUser" : patch?.status === "active" ? "adminActivate" : "adminSuspend";
  const fmtDate = (ts: number) => ts ? new Date(ts).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US") : "—";

  return (
    <>
      {/* Users Table */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users size={17} className="text-accent" />
            <h2 className="text-base font-semibold">{t("adminUsersTitle")}</h2>
          </div>
          <div className="relative w-full sm:w-64">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              value={search}
              aria-label={t("adminSearchPlaceholder")}
              maxLength={254}
              onChange={(e) => { onSearch(e.target.value); }}
              placeholder={t("adminSearchPlaceholder")}
              className="block w-full rounded-lg border border-border-subtle bg-bg-secondary py-2 pr-3 pl-8 text-xs text-text-primary focus:border-accent"
            />
          </div>
        </div>

        <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle text-xs">
          {users.length === 0 ? (
            <p className="px-4 py-3 text-text-muted">{t("adminNoUsers")}</p>
          ) : (
            users.map((u) => {
              const isSelf = u.id === account?.id;
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar name={u.displayName} email={u.email} avatar={u.avatar} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-text-primary">
                        <span className="truncate">{u.displayName || u.email.split("@")[0]}</span>
                        {isSelf && (
                          <span className="rounded bg-bg-hover px-1.5 py-0.5 text-[10px] text-text-secondary">
                            {t("adminYou")}
                          </span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.role === "admin" ? "bg-accent-soft text-accent" : "bg-bg-hover text-text-secondary"}`}>
                          {u.role === "admin" ? t("accRoleAdmin") : t("accRoleUser")}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.status === "active" ? "bg-emerald-500/15 text-emerald-500" : "bg-danger-soft text-danger"}`}>
                          {u.status === "active" ? t("adminStatusActive") : t("adminStatusSuspended")}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-text-muted">
                        {u.email} · {fmtDate(u.createdAt)}
                        {u.googleLinked ? " · Google" : ""}
                      </div>
                      <div className="mt-1 text-[11px] text-text-secondary">
                        {t(u.emailVerified ? "accVerified" : "accUnverified")} · {t("adminSessions")} {u.activeSessions}
                        {u.lastSeenAt > 0 && ` · ${t("accLastSeen")} ${fmtDate(u.lastSeenAt)}`}
                      </div>
                    </div>
                  </div>
                  {!isSelf && (
                    <div className="flex flex-wrap gap-1.5">
                      {u.activeSessions > 0 && <button type="button" disabled={busy}
                        onClick={() => setPending({ user: u, patch: { revokeSessions: true } })}
                        className="rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] hover:bg-bg-hover">
                        {t("adminSignOut")}
                      </button>}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPending({ user: u, patch: { role: u.role === "admin" ? "user" : "admin" } })}
                        className="rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-medium hover:bg-bg-hover cursor-pointer"
                      >
                        {u.role === "admin" ? t("adminMakeUser") : t("adminMakeAdmin")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPending({ user: u, patch: { status: u.status === "active" ? "suspended" : "active" } })}
                        className={`rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          u.status === "active" ? "text-danger hover:bg-danger-soft" : "text-emerald-500 hover:bg-emerald-500/10"
                        }`}
                      >
                        {u.status === "active" ? t("adminSuspend") : t("adminActivate")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        {(page > 0 || hasMore) && <div className="flex items-center justify-between text-xs">
          <button disabled={!page} className="text-accent disabled:opacity-40" onClick={() => setPage(page - 1)}>{t("adminPrev")}</button>
          <span>{page + 1}</span>
          <button disabled={!hasMore} className="text-accent disabled:opacity-40" onClick={() => setPage(page + 1)}>{t("adminNext")}</button>
        </div>}
      </section>
      <ConfirmDialog
        open={Boolean(pending)}
        title={t(action)}
        description={[pending?.user.email, (patch?.role || patch?.status === "suspended") && t("adminConfirm")].filter(Boolean).join("\n")}
        loading={busy}
        danger={patch?.status !== "active"}
        confirmLabel={t(action)}
        cancelLabel={t("cancel")}
        onCancel={() => setPending(undefined)}
        onConfirm={async () => {
          if (!pending) return;
          await onUpdate(pending.user.id, pending.patch);
          setPending(undefined);
        }}
      />
    </>
  );
}
