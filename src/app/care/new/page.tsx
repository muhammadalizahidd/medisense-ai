import { redirect } from "next/navigation";

/** Everyone is added on the Intake page now. */
export default function NewReferralPage() {
  redirect("/care/intake?who=new");
}
