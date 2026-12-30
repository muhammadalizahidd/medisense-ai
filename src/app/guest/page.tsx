import type { Metadata } from "next";
import { GuestHome } from "@/features/live/guest-home";
import { PublicShell } from "@/features/live/public-shell";

export const metadata: Metadata = { title: "Continue as a guest · Medisense" };

/** For anyone without an account: refer someone, open a video visit link, or ask for a call. */
export default function GuestPage() {
  return (
    <PublicShell title="How can we help?" description="You don't need an account for any of these.">
      <GuestHome />
    </PublicShell>
  );
}
