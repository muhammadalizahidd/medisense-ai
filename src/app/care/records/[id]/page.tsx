import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { RecordPage } from "@/features/live/record-page";
import { loadFlow } from "@/server/admin-flow";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Clinical record · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/records/${id}`, "admin"))) return <OfflinePage />;
  if (/^[0-9a-f]{24}$/.test(id))
    return (
      <PageContainer>
        <RecordPage clientId={id} base="/care/records" />
      </PageContainer>
    );
  // The calendar and the dashboard know a patient by the workflow's id; the record is the live one.
  const patient = (await loadFlow()).patients.find((p) => p.id === id);
  if (patient?.liveClientId) redirect(`/care/records/${patient.liveClientId}`);
  return (
    <PageContainer>
      <div className="rounded-card border border-dashed border-border-strong p-10 text-center text-body text-ink-700">
        <p>
          {patient
            ? `${patient.name} has no clinical record yet. It starts when a visit is opened or booked.`
            : "This patient isn't on record any more."}
        </p>
        <ButtonLink href="/care/records" className="mt-4">
          Back to Clinical records
        </ButtonLink>
      </div>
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
