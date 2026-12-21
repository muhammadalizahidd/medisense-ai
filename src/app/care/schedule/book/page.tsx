import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { BookVisit } from "@/features/admin-flow/book-visit";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Book a visit · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/schedule/book", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <BookVisit />
    </PageContainer>
  );
}

/** The one booking form, with the same checks wherever it opens from. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
