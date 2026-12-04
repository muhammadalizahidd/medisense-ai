import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ResultViewer } from "@/features/ask/result-viewer";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Report · Medisense" };

type Props = { params: Promise<{ id: string }> };

async function PageContent({ params }: Props) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/reports/results/${id}`, "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ResultViewer id={id} />
    </PageContainer>
  );
}

/** One saved custom report: summary, breakdown and every row, with its PDF. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
