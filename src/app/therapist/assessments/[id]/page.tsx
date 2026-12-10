import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { AssessmentFlow } from "@/features/live/assessment/assessment-flow";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Assessment · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/therapist/assessments/${id}`, "therapist"))) return <OfflinePage />;
  return (
    <PageContainer>
      <AssessmentFlow id={id} base="/therapist/assessments" />
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
