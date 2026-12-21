import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { LeaveRequests } from "@/features/admin-flow/leave-requests";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Leave requests · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/therapists/leave", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <LeaveRequests />
    </PageContainer>
  );
}

/** Therapist leave, approved only once every booked visit in that time has a plan. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
