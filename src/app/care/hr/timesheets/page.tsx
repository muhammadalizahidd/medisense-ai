import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { TimesheetBoard } from "@/features/live/timesheet-board";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Timesheets · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/hr/timesheets", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <TimesheetBoard />
    </PageContainer>
  );
}

/** Each therapist's week, for approval and payroll. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
