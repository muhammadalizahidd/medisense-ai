import { Suspense } from "react";
import type { Metadata } from "next";
import { PhoneLoading } from "@/components/ui/page";
import { ClientApp } from "@/features/live/client-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Patient app · Medisense" };

async function Content() {
  return <ClientApp demoAccounts={await appDemoAccounts("patient")} />;
}

/** The demo accounts are read per request, inside Suspense, so the phone frame shows at once. */
export default function ClientAppPage() {
  return (
    <Suspense fallback={<PhoneLoading />}>
      <Content />
    </Suspense>
  );
}
