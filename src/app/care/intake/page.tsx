import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { Intake } from "@/features/admin-flow/intake/intake";
import { OfflinePage } from "@/features/live/offline-page";
import { inboxRefFor } from "@/server/admin-flow";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Intake · Medisense" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function PageContent({ searchParams }: Props) {
  if (!(await requirePageUser("/care/intake", "admin"))) return <OfflinePage />;
  const { who } = await searchParams;
  if (typeof who === "string" && /^[a-f\d]{24}$/.test(who)) {
    const ref = await inboxRefFor(who);
    if (ref) redirect(`/care/intake?who=${ref}`);
  }
  return (
    <PageContainer>
      <Intake />
    </PageContainer>
  );
}

/** Everyone on their way to becoming a patient, however they came. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
