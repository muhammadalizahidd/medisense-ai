import { Suspense } from "react";
import type { Metadata } from "next";
import { PhoneLoading } from "@/components/ui/page";
import { TherapistApp } from "@/features/live/therapist-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Therapist app · Medisense" };

async function Content() {
  return <TherapistApp demoAccounts={await appDemoAccounts("therapist")} />;
}

/** The demo accounts are read per request, inside Suspense, so the phone frame shows at once. */
export default function TherapistAppPage() {
  return (
    <Suspense fallback={<PhoneLoading />}>
      <Content />
    </Suspense>
  );
}
