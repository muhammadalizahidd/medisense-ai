import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { StaffRecord } from "@/features/admin-flow/people/staff-record";
import { OfflinePage } from "@/features/live/offline-page";
import { collections } from "@/server/db";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Staff record · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/therapists/${id}`, "admin"))) return <OfflinePage />;
  // Older links use the database id; the staff record is found by the therapist's short name.
  if (/^[0-9a-f]{24}$/.test(id)) {
    const { therapists } = await collections();
    const live = await therapists.findOne({ _id: new ObjectId(id) });
    redirect(live?.slug ? `/care/therapists/${live.slug}` : "/care/therapists");
  }
  return (
    <PageContainer>
      <StaffRecord id={id} />
    </PageContainer>
  );
}

/** One therapist: hours, who they can see, checks, caseload and leave. */
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
