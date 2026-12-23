import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { isPracticeId } from "@/lib/admin-flow/live-visits";
import { OpenPracticeVisit } from "@/features/live/practice-visit";
import { PatientProfile } from "@/features/live/profile/patient-profile";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Patient · Medisense" };

async function TherapistPatientPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/therapist/patients/${id}`, "therapist"))) return <OfflinePage />;
  return (
    <PageContainer>
      {isPracticeId(id) ? (
        <OpenPracticeVisit id={id} to="patient" />
      ) : (
        <PatientProfile clientId={id} base="/therapist" />
      )}
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function TherapistPatientPage(
  props: Parameters<typeof TherapistPatientPageContent>[0],
) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TherapistPatientPageContent {...props} />
    </Suspense>
  );
}
