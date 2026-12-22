import { z } from "zod";

export const USER_ROLES = ["user", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["active", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const REGISTRATION_MODES = ["open", "invite", "closed"] as const;
export type RegistrationMode = (typeof REGISTRATION_MODES)[number];

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;
export const MAX_AVATAR_BYTES = 256 * 1024;
export const MAX_AVATAR_DATA_URL_LENGTH = 360_000;

export const credentialsSchema = z.object({
  action: z.enum(["register", "login"]),
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  displayName: z.string().trim().min(1).max(80).optional(),
  rememberMe: z.boolean().optional(),
  inviteCode: z.string().trim().max(128).optional(),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export const loginSchema = z.object({
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  rememberMe: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const avatarSchema = z
  .string()
  .max(MAX_AVATAR_DATA_URL_LENGTH)
  .refine((value) => {
    if (value === "") return true;
    if (/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)) {
      const base64 = value.slice(value.indexOf(",") + 1);
      const bytes = Math.floor((base64.length * 3) / 4);
      return bytes <= MAX_AVATAR_BYTES;
    }
    try {
      const url = new URL(value);
      return url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Avatar must be an https URL or compressed WebP/PNG/JPEG under 256 KB")
  .nullable();

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().max(80).nullable().optional(),
  avatar: avatarSchema.optional(),
});
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const setPasswordSchema = z.object({
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});
export type SetPasswordInput = z.infer<typeof setPasswordSchema>;

export const requestEmailChangeSchema = z.object({
  newEmail: z.string().trim().max(254).email().toLowerCase(),
  currentPassword: z.string().max(PASSWORD_MAX_LENGTH).optional(),
});
export type RequestEmailChangeInput = z.infer<typeof requestEmailChangeSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().max(254).email().toLowerCase(),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyTokenSchema = z.object({
  token: z.string().trim().min(16).max(256),
});

export const linkGoogleConfirmSchema = z.object({
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export const deleteAccountSchema = z.object({
  confirmEmail: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().max(PASSWORD_MAX_LENGTH).optional(),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export const createInviteSchema = z.object({
  email: z.string().trim().max(254).email().toLowerCase().nullable().optional(),
  role: z.enum(USER_ROLES).optional(),
  maxUses: z.number().int().min(1).max(100).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const adminUpdateUserSchema = z.object({
  revokeSessions: z.boolean().optional(),
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(USER_ROLES).optional(),
});
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

export const adminSettingsSchema = z.object({
  registrationMode: z.enum(REGISTRATION_MODES),
});

export interface Account {
  id: string;
  email: string;
  displayName: string | null;
  avatar: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  emailVerifiedAt: number | null;
  hasPassword: boolean;
  createdAt: number;
}

export interface AccountProfile extends Account {
  googleLinked: boolean;
  googleEmail: string | null;
  googleEnabled: boolean;
  emailDeliveryConfigured: boolean;
}

export interface SessionInfo {
  id: string;
  userAgent: string;
  deviceLabel: string;
  ip: string;
  createdAt: number;
  lastSeenAt: number;
  expires: number;
  rememberMe: boolean;
  current: boolean;
}

export interface AdminUserSummary {
  activeSessions: number;
  lastSeenAt: number;
  id: string;
  email: string;
  displayName: string | null;
  avatar: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface InviteSummary {
  id: string;
  email: string | null;
  role: UserRole;
  maxUses: number;
  uses: number;
  expires: number;
  revokedAt: number | null;
  createdAt: number;
}

export interface AuthPageConfig {
  registrationMode: RegistrationMode;
  googleEnabled: boolean;
  emailDeliveryConfigured: boolean;
}
