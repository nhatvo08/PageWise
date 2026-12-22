"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut, Settings, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { reloadSession, signOut } from "../api";
import { UserAvatar } from "./UserAvatar";

export function AccountMenu({
  variant = "compact",
  collapsed = false,
}: {
  variant?: "compact" | "sidebar";
  collapsed?: boolean;
}) {
  const { account, accountEmail, t } = useApp();
  const [failed, setFailed] = useState(false);
  const email = account?.email ?? accountEmail;
  if (!email) return null;

  const displayName = account?.displayName?.trim() || email.split("@")[0] || email;
  const isAdmin = account?.role === "admin";
  const unverified = account ? !account.emailVerified : false;

  const menuLinks = (
    <>
      <Link
        href="/settings?tab=account-profile"
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text-primary hover:bg-bg-hover transition-colors"
      >
        <Settings size={14} className="text-text-muted" />
        {t("authManageAccount")}
      </Link>
      {isAdmin && (
        <Link
          href="/settings?tab=admin-users"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text-primary hover:bg-bg-hover transition-colors"
        >
          <ShieldCheck size={14} className="text-accent" />
          {t("authAdminPanel")}
        </Link>
      )}
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-danger hover:bg-danger-soft transition-colors cursor-pointer"
        onClick={() => signOut().then(() => reloadSession("/login")).catch(() => setFailed(true))}
      >
        <LogOut size={14} /> {t("authLogout")}
      </button>
      {failed && <p role="alert" className="px-2 pt-1 text-danger">{t("authError")}</p>}
    </>
  );

  if (variant === "sidebar") {
    return (
      <details
        className="relative"
        onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.open = false; }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
      >
        <summary
          aria-label={t("authAccount")}
          title={email}
          className={
            collapsed
              ? "flex h-10 w-full cursor-pointer list-none items-center justify-center rounded-lg transition-colors hover:bg-bg-hover/70"
              : "flex w-full cursor-pointer list-none items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-bg-hover/70"
          }
        >
          <div className="relative">
            <UserAvatar name={account?.displayName} email={email} avatar={account?.avatar} size="sm" />
            {unverified && (
              <span
                title={t("accUnverified")}
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-sidebar-bg"
              />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1 text-left leading-tight">
              <div className="truncate text-[13px] font-medium text-text-primary">{displayName}</div>
              <div className="truncate text-[11px] text-text-muted">{email}</div>
            </div>
          )}
        </summary>
        <div className="absolute left-0 bottom-full mb-1.5 w-60 rounded-xl border border-border-strong bg-bg-elevated p-2 text-xs shadow-xl z-50 space-y-0.5">
          <div className="px-2 py-1.5 border-b border-border-subtle mb-1">
            <div className="truncate font-medium text-text-primary">{displayName}</div>
            <div className="truncate text-[11px] text-text-muted" title={email}>{email}</div>
          </div>
          {menuLinks}
        </div>
      </details>
    );
  }

  return (
    <details
      className="relative"
      onKeyDown={(e) => { if (e.key === "Escape") e.currentTarget.open = false; }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
    >
      <summary
        aria-label={t("authAccount")}
        title={email}
        className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full"
      >
        <UserAvatar name={account?.displayName} email={email} avatar={account?.avatar} size="sm" />
      </summary>
      <div className="absolute right-0 top-10 w-60 rounded-xl border border-border-strong bg-bg-elevated p-2 text-xs shadow-xl z-50 space-y-0.5">
        <div className="px-2 py-1.5 border-b border-border-subtle mb-1">
          <div className="truncate font-medium text-text-primary">{displayName}</div>
          <div className="truncate text-[11px] text-text-muted" title={email}>{email}</div>
        </div>
        {menuLinks}
      </div>
    </details>
  );
}
