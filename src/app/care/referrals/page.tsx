import { TabRedirect } from "@/components/ui/tab-redirect";

/** The referrals list is the left side of Intake. */
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <TabRedirect to="/care/intake" searchParams={searchParams} />;
}
