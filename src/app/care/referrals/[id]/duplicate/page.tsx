import { IntakeRedirect } from "@/features/admin-flow/intake/redirect";

/** The duplicate check sits beside the person on the Intake page. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <IntakeRedirect to={async () => ({ who: (await params).id })} />;
}
