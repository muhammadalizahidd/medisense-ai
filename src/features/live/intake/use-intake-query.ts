"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type AddKind = "patient" | "referral";

/**
 * Lets any link open the intake modal the same way: `?add=patient` or `?add=referral` on the
 * Patients page, `from=ai` when a referral was read by AI. `clear` takes them off the address
 * again when the modal closes, so a refresh doesn't reopen it.
 */
export function useIntakeQuery() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const add = params.get("add");
  const kind: AddKind | null = add === "referral" || add === "patient" ? add : null;
  const clear = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("add");
    next.delete("from");
    const query = next.toString();
    router.replace(query ? `${path}?${query}` : path, { scroll: false });
  };
  return { add: kind, fromAi: params.get("from") === "ai", clear };
}
