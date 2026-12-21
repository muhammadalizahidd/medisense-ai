import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { MyPatients } from "@/features/live/my-patients/my-patients";
import { TherapistFlowBand } from "@/features/admin-flow/therapist-offer";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "My patients · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/therapist/patients", "therapist"))) return <OfflinePage />;
  return (
    <PageContainer>
      <TherapistFlowBand />
      <MyPatients />
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
