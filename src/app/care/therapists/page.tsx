import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { TherapistList } from "@/features/admin-flow/people/therapist-list";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Therapists · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/therapists", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <TherapistList />
    </PageContainer>
  );
}

/** Everyone on the team, with what needs attention first. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
