import type { Metadata } from "next";
import { TherapistApp } from "@/features/live/therapist-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Therapist app · Medisense" };

export default async function TherapistAppPage() {
  return <TherapistApp demoAccounts={await appDemoAccounts("therapist")} />;
}
