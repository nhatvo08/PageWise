import { accountIncludingPending } from "@/features/auth/server";
import { VerifyEmailPanel } from "@/features/auth";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const mode = params.mode === "change-email" ? "change-email" : "verify";
  const account = await accountIncludingPending();
  return <VerifyEmailPanel token={params.token || ""} mode={mode} pendingEmail={account && !account.emailVerified ? account.email : undefined} />;
}
