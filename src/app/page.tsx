import { redirect } from "next/navigation";

/**
 * The organisation dashboard lives at /admin/home. Signed-in patients and therapists never reach
 * here: the proxy sends them to their own home first.
 */
export default function RootPage() {
  redirect("/admin/home");
}
