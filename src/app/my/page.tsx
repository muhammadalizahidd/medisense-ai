import { redirect } from "next/navigation";

/** The portal moved to /patient/…; old /my and /my?view=… links open the same page there. */
export default async function MyPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const { view } = await searchParams;
  const page = typeof view === "string" && /^[a-z]+$/.test(view) ? view : "home";
  redirect(`/patient/${page}`);
}
