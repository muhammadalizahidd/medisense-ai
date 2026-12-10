import type { Metadata } from "next";
import { ReferPatientForm } from "@/features/live/intake/refer-patient-form";

export const metadata: Metadata = {
  title: "Refer a patient · Medisense",
  robots: { index: false, follow: false },
};

/** The referral form inside the patient app: the add-patient questions, linked to the referrer. */
export default function AppReferralPage() {
  return (
    <main className="min-h-dvh bg-surface">
      {/* Scrolling stays, but no scrollbars inside the phone. */}
      <style>{`html,body{overflow-x:clip;scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}`}</style>
      <ReferPatientForm embedded />
    </main>
  );
}
