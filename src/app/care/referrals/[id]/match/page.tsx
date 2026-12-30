import { IntakeRedirect } from "@/features/admin-flow/intake/redirect";

/** Choosing a therapist sits beside the person on the Intake page. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <IntakeRedirect to={async () => ({ who: (await params).id })} />;
}
