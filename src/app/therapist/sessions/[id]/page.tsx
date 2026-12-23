import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { isPracticeId } from "@/lib/admin-flow/live-visits";
import { OpenPracticeVisit } from "@/features/live/practice-visit";
import { SessionWorkspace } from "@/features/live/session-workspace";
import { SessionPage } from "@/features/live/unified/session-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Session · Medisense" };

async function PageContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const { view } = await searchParams;
  const user = await requirePageUser(`/therapist/sessions/${id}`, "therapist", "admin");
  if (!user) return <OfflinePage />;
  // Older links send staff of either role here; each role has its own home for sessions.
  if (user.role !== "therapist") redirect(`/care/sessions/${id}`);
  if (isPracticeId(id))
    return (
      <PageContainer>
        <OpenPracticeVisit id={id} to="visit" />
      </PageContainer>
    );
  return (
    <PageContainer>
      {/* The four-step window is the session screen; the full record keeps the rest (telehealth,
          sign-off actions, history) one link away. */}
      {view === "full" ? (
        <SessionWorkspace id={id} base="/therapist/sessions" />
      ) : (
        <SessionPage id={id} base="/therapist/sessions" />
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
