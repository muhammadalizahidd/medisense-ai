import { IntakeRedirect } from "@/features/admin-flow/intake/redirect";

/** Adding, editing and approving someone all happen in the one intake form. */
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <IntakeRedirect
      to={async () => {
        const q = await searchParams;
        const one = (k: string) => (typeof q[k] === "string" ? q[k] : undefined);
        const who = one("edit") ?? one("accept");
        return who ? { who } : { who: "new", family: one("family"), channel: one("channel") };
      }}
    />
  );
}
