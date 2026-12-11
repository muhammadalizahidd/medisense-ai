import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { ScheduleBoard } from "@/features/live/schedule-board";
import { requirePageUser } from "@/server/page-auth";
import { warmBoard } from "@/server/scheduling";

export const metadata: Metadata = { title: "Scheduling · Medisense" };

async function ScheduleContent() {
  if (!(await requirePageUser("/care/schedule", "admin"))) return <OfflinePage />;
  // Start this month's board now, so it is ready (or nearly) when the calendar asks for it.
  warmBoard();
  return (
    <PageContainer>
      <ScheduleBoard />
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
