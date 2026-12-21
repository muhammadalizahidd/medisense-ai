import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { RecordPage } from "@/features/live/record-page";
import { FlowRecord } from "@/features/admin-flow/flow-record";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Clinical record · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/records/${id}`, "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      {/* Workflow patients have readable ids; database records keep the live record page. */}
      {/^[0-9a-f]{24}$/.test(id) ? (
        <RecordPage clientId={id} base="/care/records" />
      ) : (
        <FlowRecord id={id} />
      )}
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
