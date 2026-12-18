import type { viAuth } from "../vi/auth";

export const enAuth = {
  authLogin: "Sign in",
  authRegister: "Create account",
  authWelcome: "Welcome back",
  authIntro: "Sign in to pick up where you left off.",
  authCreate: "Keep your documents, notes and flashcards in your own workspace.",
  authEmail: "Email",
  authPassword: "Password",
  authShow: "Show password",
  authHide: "Hide password",
  authLength: "Use 12 to 256 characters.",
  authNew: "New to PageWise?",
  authExisting: "Already have an account?",
  authInvalid: "Incorrect email or password.",
  authUnavailable: "We couldn’t create an account with this email. Try signing in.",
  authLimited: "Too many attempts. Try again in 15 minutes.",
  authError: "Couldn’t reach the account service. Please try again.",
  authInput: "Check your email and password length.",
  authLogout: "Sign out",
  authAccount: "Account",
  authWait: "Please wait…",
} as const satisfies Record<keyof typeof viAuth, string>;
