import { IntakeRedirect } from "@/features/admin-flow/intake/redirect";

/** Emails and faxes are checked on the Intake page. */
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <IntakeRedirect
      to={async () => {
        const { id } = await searchParams;
        return { stage: "to-check", who: typeof id === "string" ? id : undefined };
      }}
    />
  );
}
