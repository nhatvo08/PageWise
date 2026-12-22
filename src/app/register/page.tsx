import { redirect } from "next/navigation";
import { AuthForm } from "@/features/auth";
import {
  currentAccount,
  getRegistrationMode,
  isGoogleOAuthEnabled,
  sanitizeNextPath,
} from "@/features/auth/server";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; invite?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, "/");
  const account = await currentAccount();
  if (account) redirect(nextPath);

  const registrationMode = await getRegistrationMode();
  const googleEnabled = isGoogleOAuthEnabled();

  return (
    <AuthForm
      mode="register"
      registrationMode={registrationMode}
      googleEnabled={googleEnabled}
      nextPath={nextPath}
      initialError={params.error}
      initialInviteCode={params.invite || ""}
    />
  );
}
