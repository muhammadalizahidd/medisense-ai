import { Suspense } from "react";
import type { Metadata } from "next";
import { PhoneLoading } from "@/components/ui/page";
import { AdminApp } from "@/features/live/admin-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Admin app · Medisense" };

async function Content() {
  return <AdminApp demoAccounts={await appDemoAccounts("staff")} />;
}

/** The demo accounts are read per request, inside Suspense, so the phone frame shows at once. */
export default function AdminAppPage() {
  return (
    <Suspense fallback={<PhoneLoading />}>
      <Content />
    </Suspense>
  );
}
