import type { Metadata } from "next";
import { AdminApp } from "@/features/live/admin-app";
import { appDemoAccounts } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Admin app · Medisense" };

export default async function AdminAppPage() {
  return <AdminApp demoAccounts={await appDemoAccounts("staff")} />;
}
