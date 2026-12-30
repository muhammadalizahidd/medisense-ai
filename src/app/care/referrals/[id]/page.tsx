import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer, PageLoading } from "@/components/ui/page";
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
  const who = /^[a-f\d]{24}$/.test(id) ? await inboxRefFor(id) : id;
  // Links and notifications open the person at Intake. ?record=1 asks for their files and history.
  if (who)
    redirect(
      `/care/intake?who=${encodeURIComponent(who)}${(await searchParams).record ? "&view=record" : ""}`,
    );
  return (
    <PageContainer>
      {/* A website referral from before Intake, which has no entry there. */}
      <ReferralDetail id={id} />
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
