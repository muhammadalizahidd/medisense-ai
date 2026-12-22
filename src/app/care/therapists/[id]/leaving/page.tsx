import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { TherapistLeaving } from "@/features/admin-flow/people/therapist-leaving";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Therapist leaving · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/therapists/${id}/leaving`, "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <TherapistLeaving id={id} />
    </PageContainer>
  );
}

/** Hands over every patient before the last day. */
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
