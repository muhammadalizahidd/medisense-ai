import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { FlowCalendar } from "@/features/admin-flow/calendar";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Calendar · Medisense" };

async function ScheduleContent() {
  if (!(await requirePageUser("/care/schedule", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <FlowCalendar />
    </PageContainer>
  );
}

/** Module 05: the scheduling board. The session is checked inside Suspense. */
export default function SchedulePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ScheduleContent />
    </Suspense>
  );
}
