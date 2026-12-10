import { redirect } from "next/navigation";

/** Staff now enter a referral in the one intake modal on the Patients page. */
export default function NewReferralPage() {
  redirect("/care?add=referral");
}
