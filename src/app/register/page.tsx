import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/features/live/bits";
import { PublicShell } from "@/features/live/public-shell";
import { RegisterPage } from "@/features/live/register-page";
import { homeFor } from "@/lib/live/routes";
import { currentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Create an account · Medisense" };

async function Gate() {
  const user = await currentUser().catch(() => null);
  if (user) redirect(homeFor(user.role));
  return <RegisterPage />;
}

export default function Register() {
  return (
    <PublicShell
      title="Create an account"
      description="For anyone who would like therapy for themselves or a family member. Referred by someone else already? We'll give you your sign-in details once the referral is accepted."
    >
      <Suspense fallback={<Skeleton className="h-150" />}>
        <Gate />
      </Suspense>
    </PublicShell>
  );
}
