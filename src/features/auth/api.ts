import { apiFetch } from "@/shared/api/http-client";
import type {
  AccountProfile,
  AdminUpdateUserInput,
  AdminUserSummary,
  ChangePasswordInput,
  CreateInviteInput,
  Credentials,
  DeleteAccountInput,
  ForgotPasswordInput,
  InviteSummary,
  ProfileUpdateInput,
  RegistrationMode,
  RequestEmailChangeInput,
  ResetPasswordInput,
  SessionInfo,
  SetPasswordInput,
} from "./schemas";

export const signIn = (body: Credentials) =>
  apiFetch<{ ok: true }>("/api/auth", { method: "POST", body });

export const signOut = () =>
  apiFetch<{ ok: true }>("/api/auth", { method: "DELETE" });

export const forgotPasswordApi = (body: ForgotPasswordInput) =>
  apiFetch<{ ok: true; delivered: boolean }>("/api/auth/forgot-password", {
    method: "POST",
    body,
  });

export const resetPasswordApi = (body: ResetPasswordInput) =>
  apiFetch<{ ok: true }>("/api/auth/reset-password", { method: "POST", body });

export const verifyEmailApi = (token: string, mode?: "verify" | "change-email") =>
  apiFetch<{ ok: true; email?: string }>(
    mode === "change-email" ? "/api/auth/change-email/confirm" : "/api/auth/verify-email",
    { method: "POST", body: { token } }
  );

export const confirmGoogleLinkApi = (password: string) =>
  apiFetch<{ ok: true; next: string }>("/api/auth/google/link-confirm", {
    method: "POST",
    body: { password },
  });

export const fetchAccountProfileApi = () =>
  apiFetch<{ profile: AccountProfile }>("/api/auth/account");

export const updateAccountProfileApi = (body: ProfileUpdateInput) =>
  apiFetch<{ profile: AccountProfile }>("/api/auth/account", {
    method: "PATCH",
    body,
  });

export const deleteAccountApi = (body: DeleteAccountInput) =>
  apiFetch<{ ok: true }>("/api/auth/account", { method: "DELETE", body });

export const resendVerificationApi = () =>
  apiFetch<{ ok: true; delivered: boolean }>("/api/auth/verify-email/resend", {
    method: "POST",
    body: {},
  });

export const changePasswordApi = (body: ChangePasswordInput) =>
  apiFetch<{ ok: true }>("/api/auth/password", { method: "POST", body });

export const setPasswordApi = (body: SetPasswordInput) =>
  apiFetch<{ ok: true }>("/api/auth/password", { method: "PUT", body });

export const requestEmailChangeApi = (body: RequestEmailChangeInput) =>
  apiFetch<{ ok: true; delivered: boolean }>("/api/auth/change-email", {
    method: "POST",
    body,
  });

export const unlinkGoogleApi = () =>
  apiFetch<{ ok: true }>("/api/auth/google/unlink", { method: "DELETE" });

export const fetchSessionsApi = () =>
  apiFetch<{ sessions: SessionInfo[] }>("/api/auth/sessions");

export const revokeSessionApi = (id: string) =>
  apiFetch<{ ok: true }>(`/api/auth/sessions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

export const revokeOtherSessionsApi = () =>
  apiFetch<{ ok: true; revoked: number }>("/api/auth/sessions", {
    method: "DELETE",
  });

export const fetchAdminOverviewApi = (search = "", page = 0) =>
  apiFetch<{
    users: AdminUserSummary[];
    hasMore: boolean;
    invites: InviteSummary[];
    registrationMode: RegistrationMode;
  }>(`/api/auth/admin/users?page=${page}&q=${encodeURIComponent(search)}`);

export const updateAdminUserApi = (id: string, body: AdminUpdateUserInput) =>
  apiFetch<{ ok: true }>(`/api/auth/admin/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
  });

export const updateRegistrationModeApi = (registrationMode: RegistrationMode) =>
  apiFetch<{ registrationMode: RegistrationMode }>("/api/auth/admin/settings", {
    method: "PUT",
    body: { registrationMode },
  });

export const createInviteApi = (body: CreateInviteInput) =>
  apiFetch<{ code: string; invite: InviteSummary }>("/api/auth/admin/invites", {
    method: "POST",
    body,
  });

export const revokeInviteApi = (id: string) =>
  apiFetch<{ ok: true }>(`/api/auth/admin/invites/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

export function notifySessionChanged() {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("pw_session");
    channel.postMessage("changed");
    channel.close();
  }
}

export function reloadSession(targetUrl?: string) {
  notifySessionChanged();
  if (targetUrl) {
    window.location.assign(targetUrl);
  } else {
    window.location.reload();
  }
}
