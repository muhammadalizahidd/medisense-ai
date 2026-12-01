import { TabRedirect } from "@/components/ui/tab-redirect";

/** Therapist reports now live with their progress: one place for figures and clinical reports. */
// The rest of the address is kept, so a page opened inside an app keeps the app's look.
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <TabRedirect to="/therapist/progress" searchParams={searchParams} />;
}
