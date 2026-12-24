import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { FlowReferralDetail } from "@/features/admin-flow/referral-detail";
import { OfflinePage } from "@/features/live/offline-page";
import { ReferralDetail } from "@/features/live/referral-detail";
import { inboxRefFor } from "@/server/admin-flow";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Referral · Medisense" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function ReferralPageContent({ params, searchParams }: Props) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/referrals/${id}`, "admin"))) return <OfflinePage />;
  const inbox = /^[a-f\d]{24}$/.test(id) ? await inboxRefFor(id) : null;
  // Older links and notifications open the inbox's page. ?record=1 asks for the website copy.
  if (inbox && !(await searchParams).record) redirect(`/care/referrals/${inbox}`);
  return (
    <PageContainer>
      {/^REF-/.test(id) ? (
        <FlowReferralDetail id={id} />
      ) : (
        <ReferralDetail id={id} inbox={inbox ?? undefined} />
      )}
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function ReferralPage(props: Props) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ReferralPageContent {...props} />
    </Suspense>
  );
}
