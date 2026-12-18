import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { PlanWorkspace } from "@/features/live/plan-workspace";
import { requirePageUser } from "@/server/page-auth";
import { otWorkspaceFor } from "@/server/plan-home";

export const metadata: Metadata = { title: "Treatment plan · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser(`/therapist/plans/${id}`, "therapist", "admin");
  if (!user) return <OfflinePage />;
  // Older links send staff of either role here; each role has its own home for plans.
  if (user.role !== "therapist") redirect(`/care/plans/${id}`);
  // An OT plan is worked in its assessment's workspace; the standalone page is for the rest.
  const workspace = await otWorkspaceFor(id);
  if (workspace) redirect(`/therapist/assessments/${workspace}?tab=plan`);
  return (
    <PageContainer>
      <PlanWorkspace id={id} base="/therapist/plans" />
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
