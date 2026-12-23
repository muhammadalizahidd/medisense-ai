import { Suspense } from "react";
import { PageContainer } from "@/components/ui/page";
import { AdminDashboard } from "@/features/admin-flow/dashboard/dashboard";
import { DashboardSkeleton } from "@/features/admin-flow/dashboard/skeleton";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

/** The Dashboard is every admin's home; what it offers follows the pages their role opens. */
async function DashboardContent() {
  if (!(await requirePageUser("/admin/home", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <AdminDashboard />
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function AdminHomePage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <DashboardSkeleton />
        </PageContainer>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
