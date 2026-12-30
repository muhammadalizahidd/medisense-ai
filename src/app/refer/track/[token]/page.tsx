import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { PublicShell } from "@/features/live/public-shell";

export const metadata: Metadata = {
  title: "Referral received · Medisense",
  robots: { index: false, follow: false },
};

/** Old private links still open, but a referral's progress is no longer shown to whoever sent it. */
export default function TrackPage() {
  return (
    <PublicShell title="We don't show referral progress online">
      <div className="max-w-160 rounded-card border border-border bg-surface p-6 text-body text-ink-700">
        <p>
          To keep people&apos;s care private, our team contacts the patient or their family
          directly. If we need something from you, we&apos;ll phone you.
        </p>
        <p className="mt-3">
          Questions? Call us on <a href="tel:0730004100">07 3000 4100</a> with your reference
          number.
        </p>
        <ButtonLink href="/refer" className="mt-5">
          Make a referral
        </ButtonLink>
      </div>
    </PublicShell>
  );
}
