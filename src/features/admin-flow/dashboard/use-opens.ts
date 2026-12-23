"use client";

import { useSession } from "@/lib/live/client";
import type { Opens } from "@/lib/admin-flow/dashboard";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";

/** Which pages this person's role opens, so the Dashboard never offers a link that turns them away. */
export function useOpens(): Opens {
  const { user } = useSession();
  const access = user?.role === "admin" ? pageAccessFor(user) : null;
  return (href) => canOpenPage(href, access);
}
