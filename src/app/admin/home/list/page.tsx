import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/ui/page";
import { DashboardList } from "@/features/admin-flow/dashboard/list";
import { ListSkeleton } from "@/features/admin-flow/dashboard/skeleton";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Dashboard list · Medisense" };

async function ListContent() {
  if (!(await requirePageUser("/admin/home/list", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <DashboardList />
    </PageContainer>
  );
}

export default function DashboardListPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <ListSkeleton />
        </PageContainer>
      }
    >
      <ListContent />
    </Suspense>
  );
}
