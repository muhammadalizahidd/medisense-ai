import type { Metadata } from "next";
import { ClientApp } from "@/features/live/client-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Patient app · Medisense" };

export default async function ClientAppPage() {
  return <ClientApp demoAccounts={await appDemoAccounts("patient")} />;
}
