import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { PeopleHr } from "@/features/admin-flow/people/people-hr";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "People and HR · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/hr", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <PeopleHr />
    </PageContainer>
  );
}

/** Leave, changes of hours, and registration and checks waiting for a decision. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
