import { Suspense } from "react";
import { redirect } from "next/navigation";

type Query = Record<string, string | undefined>;

async function Go({ to }: { to: () => Promise<Query> }): Promise<never> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(await to())) if (v) query.set(k, v);
  return redirect(`/care/intake?${query}`);
}

/** Sends one of the older intake pages to the same person on the Intake page. */
export function IntakeRedirect(props: { to: () => Promise<Query> }) {
  return (
    <Suspense fallback={null}>
      <Go {...props} />
    </Suspense>
  );
}
