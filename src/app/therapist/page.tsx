import { TabRedirect } from "@/components/ui/tab-redirect";

/** New patient requests now sit at the top of Patients, so the old address opens there. */
// The rest of the address is kept, so a page opened inside an app keeps the app's look.
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <TabRedirect to="/therapist/patients" searchParams={searchParams} />;
}
