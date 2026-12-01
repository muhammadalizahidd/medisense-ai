import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInScreen } from "@/features/live/sign-in-screen";
import { homeFor, safeNext } from "@/lib/live/routes";
import { currentUser } from "@/server/auth";
import { DatabaseUnavailable } from "@/server/db";
import { demoEnabled, websiteDemoAccounts } from "@/server/demo-accounts";
import { sessionUser } from "@/server/session-user";
import type { SessionUser } from "@/lib/live/types";

export const metadata: Metadata = { title: "Sign in · Medisense" };

type LoginSearch = Promise<{ next?: string; switch?: string }>;

/** Reads the address and session inside Suspense, so the page shell can show straight away. */
async function SignInGate({ searchParams }: { searchParams: LoginSearch }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  // "?switch=1" keeps the page open for someone signed in who wants another account.
  const switching = params.switch === "1";
  let offline = false;
  // Signed in with a temporary password: they choose their own here before going anywhere.
  let pending: SessionUser | null = null;
  // Someone already signed in who came to switch account (a patient opening the website).
  let current: { name: string; home: string } | null = null;
  try {
    const user = await currentUser();
    if (user?.mustChangePassword) pending = await sessionUser(user);
    else if (user && !switching) redirect(next ?? homeFor(user.role, user.staffRoles));
    else if (user) current = { name: user.name, home: homeFor(user.role, user.staffRoles) };
  } catch (error) {
    if (!(error instanceof DatabaseUnavailable)) throw error;
    offline = true;
  }
  return (
    <SignInScreen
      next={next}
      offline={offline}
      pendingUser={pending}
      current={current}
      testAccounts={pending ? null : websiteDemoAccounts()}
      oneClick={demoEnabled()}
    />
  );
}

export default function LoginPage({ searchParams }: { searchParams: LoginSearch }) {
  return (
    <Suspense fallback={<SignInScreen next={null} offline={false} testAccounts={null} />}>
      <SignInGate searchParams={searchParams} />
    </Suspense>
  );
}
