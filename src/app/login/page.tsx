import { redirect } from "next/navigation";
import { AuthForm } from "@/features/auth";
import {
  currentAccount,
  getRegistrationMode,
  isGoogleOAuthEnabled,
  sanitizeNextPath,
} from "@/features/auth/server";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; link?: string; email?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, "/");
  const account = await currentAccount();
  if (account) redirect(nextPath);

  const registrationMode = await getRegistrationMode();
  const googleEnabled = isGoogleOAuthEnabled();
  const pendingGoogleLinkEmail =
    params.link === "google" && params.email ? params.email : undefined;

  return (
    <AuthForm
      mode="login"
      registrationMode={registrationMode}
      googleEnabled={googleEnabled}
      nextPath={nextPath}
      initialError={params.error}
      pendingGoogleLinkEmail={pendingGoogleLinkEmail}
    />
  );
}
